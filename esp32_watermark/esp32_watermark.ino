/*
 * ESP32-CAM Semi-Fragile Watermarking System
 * Board: AI-Thinker ESP32-CAM with OV2640
 * 
 * Implements content-dependent semi-fragile watermarking using DCT domain
 * for image authentication and tamper detection.
 * 
 * Features:
 * - Grayscale capture at QVGA (320x240)
 * - 8x8 block DCT watermark embedding
 * - SHA-256 based content-dependent watermark generation
 * - JPEG compression with quality 85
 * - HTTP server for image delivery
 * - Timing measurements for all stages
 */

#include "esp_camera.h"
#include "esp_http_server.h"
#include "esp_timer.h"
#include "img_converters.h"
#include <mbedtls/sha256.h>
#include <string.h>

// Camera pin configuration for AI-Thinker ESP32-CAM
#define PWDN_GPIO_NUM     32
#define RESET_GPIO_NUM    -1
#define XCLK_GPIO_NUM      0
#define SIOD_GPIO_NUM     26
#define SIOC_GPIO_NUM     27
#define Y9_GPIO_NUM       35
#define Y8_GPIO_NUM       34
#define Y7_GPIO_NUM       39
#define Y6_GPIO_NUM       36
#define Y5_GPIO_NUM       21
#define Y4_GPIO_NUM       19
#define Y3_GPIO_NUM       18
#define Y2_GPIO_NUM        5
#define VSYNC_GPIO_NUM    25
#define HREF_GPIO_NUM     23
#define PCLK_GPIO_NUM     22

// Watermark parameters
#define BLOCK_SIZE         8
#define IMG_WIDTH         320
#define IMG_HEIGHT        240
#define BLOCKS_X          (IMG_WIDTH / BLOCK_SIZE)   // 40
#define BLOCKS_Y          (IMG_HEIGHT / BLOCK_SIZE)  // 30
#define TOTAL_BLOCKS      (BLOCKS_X * BLOCKS_Y)      // 1200
#define DELTA             15  // Embedding strength threshold
#define JPEG_QUALITY      85
#define QUANT_LEVEL       8   // Quantization level for block average

// Secret key for watermark generation (shared with verification script)
const char SECRET_KEY[] = "ESP32_AUTH_KEY_2024_SECURE";
const int KEY_LEN = sizeof(SECRET_KEY) - 1;

// DCT coefficient indices for embedding
#define COEFF_I  3
#define COEFF_J  2
#define COEFF_K  2
#define COEFF_L  3

// Global variables
static uint8_t* frame_buffer = NULL;
static uint8_t* dct_block = NULL;
static uint8_t* watermark_bits = NULL;
static uint8_t* jpeg_buffer = NULL;
static size_t jpeg_buffer_len = 0;
static unsigned long last_capture_time = 0;

// ============================================================
// Integer DCT 8x8 Implementation (Fast Loeffler's Algorithm)
// ============================================================

// Cosine table for 8-point DCT (scaled by 256 for integer arithmetic)
// C[k] = cos(k * PI / 16) * 256
static const int16_t COS_TABLE[8] = {
    256, 251, 236, 213, 181, 142, 97, 49
};

// Sine table for 8-point DCT (scaled by 256)
static const int16_t SIN_TABLE[8] = {
    0, 76, 147, 209, 256, 283, 297, 299
};

/**
 * 1D Forward DCT on 8 elements (integer approximation)
 * Input: 8 signed 16-bit values (pixel values - 128)
 * Output: 8 DCT coefficients in-place
 */
void dct1d_forward(int16_t* data) {
    int16_t tmp[8];
    
    // Stage 1: Butterfly operations
    int16_t s0 = data[0] + data[7];
    int16_t s1 = data[1] + data[6];
    int16_t s2 = data[2] + data[5];
    int16_t s3 = data[3] + data[4];
    int16_t s4 = data[3] - data[4];
    int16_t s5 = data[2] - data[5];
    int16_t s6 = data[1] - data[6];
    int16_t s7 = data[0] - data[7];
    
    // Stage 2
    int16_t t0 = s0 + s3;
    int16_t t1 = s1 + s2;
    int16_t t2 = s1 - s2;
    int16_t t3 = s0 - s3;
    int16_t t4 = s4 + s5;
    int16_t t5 = s6 + s7;
    
    // Stage 3 - rotation for odd coefficients
    int16_t r1 = ((s5 * 181) >> 8) + ((t4 - s5) * 76 >> 8);  // Approx rotation
    int16_t r2 = ((s6 * 181) >> 8) - ((t5 - s6) * 76 >> 8);
    
    // Even part
    tmp[0] = (t0 + t1) >> 1;  // DC coefficient
    tmp[2] = (t3 + ((t2 * 277) >> 8)) >> 1;
    tmp[4] = (t0 - t1) >> 1;
    tmp[6] = (t3 - ((t2 * 277) >> 8)) >> 1;
    
    // Odd part
    tmp[1] = (r1 + r2 + ((s7 * 32) >> 8)) >> 1;
    tmp[3] = (r1 - r2 + ((s4 * 136) >> 8)) >> 1;
    tmp[5] = (r1 - r2 - ((s4 * 136) >> 8)) >> 1;
    tmp[7] = (-r1 - r2 + ((s7 * 218) >> 8)) >> 1;
    
    // Scale by sqrt(2/N) factors
    tmp[0] = (tmp[0] * 181) >> 8;
    tmp[1] = (tmp[1] * 246) >> 8;
    tmp[2] = (tmp[2] * 230) >> 8;
    tmp[3] = (tmp[3] * 206) >> 8;
    tmp[4] = (tmp[4] * 181) >> 8;
    tmp[5] = (tmp[5] * 146) >> 8;
    tmp[6] = (tmp[6] * 102) >> 8;
    tmp[7] = (tmp[7] * 51) >> 8;
    
    memcpy(data, tmp, sizeof(int16_t) * 8);
}

/**
 * 2D Forward DCT on 8x8 block
 * Input: 8x8 pixel block (values 0-255)
 * Output: 8x8 DCT coefficients (int16_t)
 */
void dct2d_forward(const uint8_t* block, int16_t* coeffs) {
    int16_t temp[64];
    
    // Load block and subtract 128 (level shift)
    for (int i = 0; i < 64; i++) {
        temp[i] = (int16_t)block[i] - 128;
    }
    
    // Apply 1D DCT to each row
    for (int i = 0; i < 8; i++) {
        dct1d_forward(&temp[i * 8]);
    }
    
    // Transpose
    int16_t transposed[64];
    for (int i = 0; i < 8; i++) {
        for (int j = 0; j < 8; j++) {
            transposed[j * 8 + i] = temp[i * 8 + j];
        }
    }
    
    // Apply 1D DCT to each column (now rows after transpose)
    for (int i = 0; i < 8; i++) {
        dct1d_forward(&transposed[i * 8]);
    }
    
    // Transpose back and store
    for (int i = 0; i < 8; i++) {
        for (int j = 0; j < 8; j++) {
            coeffs[i * 8 + j] = transposed[j * 8 + i];
        }
    }
}

/**
 * 1D Inverse DCT on 8 elements
 */
void dct1d_inverse(int16_t* data) {
    int16_t tmp[8];
    
    // Undo scaling
    data[0] = (data[0] * 256) / 181;
    data[1] = (data[1] * 256) / 246;
    data[2] = (data[2] * 256) / 230;
    data[3] = (data[3] * 256) / 206;
    data[4] = (data[4] * 256) / 181;
    data[5] = (data[5] * 256) / 146;
    data[6] = (data[6] * 256) / 102;
    data[7] = (data[7] * 256) / 51;
    
    // Inverse butterfly stages (reversed)
    int16_t s0 = data[0] + data[4];
    int16_t s1 = data[2] + data[6];
    int16_t s2 = data[2] - data[6];
    int16_t s3 = data[0] - data[4];
    
    int16_t t0 = s0 + s1;
    int16_t t1 = s0 - s1;
    int16_t t2 = s3 + ((s2 * 277) >> 8);
    int16_t t3 = s3 - ((s2 * 277) >> 8);
    
    // Odd part inverse
    int16_t r1 = data[1] + data[5];
    int16_t r2 = data[3] + data[7];
    int16_t r3 = data[3] - data[7];
    int16_t r4 = data[1] - data[5];
    
    int16_t o1 = r1 + r2;
    int16_t o2 = ((r1 - r2) * 181) >> 8;
    int16_t o3 = r4 + ((r3 * 181) >> 8);
    int16_t o4 = r4 - ((r3 * 181) >> 8);
    
    // Final combination
    tmp[0] = (t0 + o1) >> 1;
    tmp[1] = (t2 + o3) >> 1;
    tmp[2] = (t2 - o3) >> 1;
    tmp[3] = (t0 - o1) >> 1;
    tmp[4] = (t3 + o2) >> 1;
    tmp[5] = (t1 + o4) >> 1;
    tmp[6] = (t1 - o4) >> 1;
    tmp[7] = (t3 - o2) >> 1;
    
    memcpy(data, tmp, sizeof(int16_t) * 8);
}

/**
 * 2D Inverse DCT on 8x8 block
 * Input: 8x8 DCT coefficients
 * Output: 8x8 pixel values (0-255)
 */
void dct2d_inverse(const int16_t* coeffs, uint8_t* block) {
    int16_t temp[64];
    
    // Copy coefficients
    memcpy(temp, coeffs, sizeof(int16_t) * 64);
    
    // Transpose
    int16_t transposed[64];
    for (int i = 0; i < 8; i++) {
        for (int j = 0; j < 8; j++) {
            transposed[j * 8 + i] = temp[i * 8 + j];
        }
    }
    
    // Apply 1D IDCT to each row
    for (int i = 0; i < 8; i++) {
        dct1d_inverse(&transposed[i * 8]);
    }
    
    // Transpose back
    for (int i = 0; i < 8; i++) {
        for (int j = 0; j < 8; j++) {
            temp[j * 8 + i] = transposed[i * 8 + j];
        }
    }
    
    // Apply 1D IDCT to each row
    for (int i = 0; i < 8; i++) {
        dct1d_inverse(&temp[i * 8]);
    }
    
    // Add 128 and clamp to 0-255
    for (int i = 0; i < 64; i++) {
        int val = (temp[i] >> 3) + 128;  // >>3 for normalization
        if (val < 0) val = 0;
        if (val > 255) val = 255;
        block[i] = (uint8_t)val;
    }
}

// ============================================================
// SHA-256 Watermark Bit Generation
// ============================================================

/**
 * Generate watermark bit for a specific block using SHA-256
 * Content-dependent: uses quantized block average + secret key
 */
uint8_t generate_watermark_bit(int block_index, uint8_t block_avg) {
    uint8_t hash_input[128];
    size_t input_len = 0;
    
    // Combine: block_index + quantized_average + secret_key
    hash_input[input_len++] = (uint8_t)(block_index >> 8);
    hash_input[input_len++] = (uint8_t)(block_index & 0xFF);
    hash_input[input_len++] = (uint8_t)(block_avg / QUANT_LEVEL);  // Quantized average
    hash_input[input_len++] = QUANT_LEVEL;
    
    // Append secret key
    memcpy(&hash_input[input_len], SECRET_KEY, KEY_LEN);
    input_len += KEY_LEN;
    
    // Compute SHA-256
    uint8_t hash[32];
    mbedtls_sha256_context ctx;
    mbedtls_sha256_init(&ctx);
    mbedtls_sha256_starts(&ctx, 0);  // 0 = SHA-256 (not SHA-224)
    mbedtls_sha256_update(&ctx, hash_input, input_len);
    mbedtls_sha256_finish(&ctx, hash);
    mbedtls_sha256_free(&ctx);
    
    // Extract one bit from hash based on block index
    int bit_pos = block_index % 256;
    int byte_pos = bit_pos / 8;
    int bit_offset = bit_pos % 8;
    
    return (hash[byte_pos] >> bit_offset) & 0x01;
}

// ============================================================
// Watermark Embedding in DCT Domain
// ============================================================

/**
 * Calculate average pixel value of an 8x8 block
 */
uint8_t calculate_block_average(const uint8_t* frame, int block_x, int block_y) {
    uint32_t sum = 0;
    int offset = block_y * BLOCK_SIZE * IMG_WIDTH + block_x * BLOCK_SIZE;
    
    for (int i = 0; i < BLOCK_SIZE; i++) {
        for (int j = 0; j < BLOCK_SIZE; j++) {
            sum += frame[offset + i * IMG_WIDTH + j];
        }
    }
    
    return (uint8_t)(sum / 64);
}

/**
 * Embed a single watermark bit into an 8x8 block
 * Modifies relationship between DCT coefficients (3,2) and (2,3)
 */
void embed_bit_in_block(uint8_t* frame, int block_x, int block_y, uint8_t bit) {
    // Extract 8x8 block
    uint8_t block[64];
    int offset = block_y * BLOCK_SIZE * IMG_WIDTH + block_x * BLOCK_SIZE;
    
    for (int i = 0; i < BLOCK_SIZE; i++) {
        for (int j = 0; j < BLOCK_SIZE; j++) {
            block[i * BLOCK_SIZE + j] = frame[offset + i * IMG_WIDTH + j];
        }
    }
    
    // Forward DCT
    int16_t coeffs[64];
    dct2d_forward(block, coeffs);
    
    // Get the two mid-frequency coefficients
    int16_t c1 = coeffs[COEFF_I * 8 + COEFF_J];  // (3,2)
    int16_t c2 = coeffs[COEFF_K * 8 + COEFF_L];  // (2,3)
    
    int diff = c1 - c2;
    
    if (bit == 1) {
        // Need c1 > c2, difference >= DELTA
        if (diff < DELTA) {
            int adjust = (DELTA - diff) / 2 + 1;
            coeffs[COEFF_I * 8 + COEFF_J] = c1 + adjust;
            coeffs[COEFF_K * 8 + COEFF_L] = c2 - adjust;
        }
    } else {
        // Need c1 < c2, difference <= -DELTA
        if (diff > -DELTA) {
            int adjust = (diff + DELTA) / 2 + 1;
            coeffs[COEFF_I * 8 + COEFF_J] = c1 - adjust;
            coeffs[COEFF_K * 8 + COEFF_L] = c2 + adjust;
        }
    }
    
    // Inverse DCT
    uint8_t modified_block[64];
    dct2d_inverse(coeffs, modified_block);
    
    // Write back to frame
    for (int i = 0; i < BLOCK_SIZE; i++) {
        for (int j = 0; j < BLOCK_SIZE; j++) {
            frame[offset + i * IMG_WIDTH + j] = modified_block[i * BLOCK_SIZE + j];
        }
    }
}

/**
 * Embed watermark into entire frame
 * Returns time taken in milliseconds
 */
unsigned long embed_watermark(uint8_t* frame) {
    unsigned long start = millis();
    
    for (int by = 0; by < BLOCKS_Y; by++) {
        for (int bx = 0; bx < BLOCKS_X; bx++) {
            int block_index = by * BLOCKS_X + bx;
            
            // Calculate block average
            uint8_t avg = calculate_block_average(frame, bx, by);
            
            // Generate content-dependent watermark bit
            uint8_t wm_bit = generate_watermark_bit(block_index, avg);
            
            // Store bit for verification reference
            if (watermark_bits) {
                watermark_bits[block_index / 8] |= (wm_bit << (block_index % 8));
            }
            
            // Embed bit into block
            embed_bit_in_block(frame, bx, by, wm_bit);
        }
    }
    
    unsigned long elapsed = millis() - start;
    return elapsed;
}

// ============================================================
// Camera Initialization
// ============================================================

bool init_camera() {
    camera_config_t config;
    config.ledc_channel = LEDC_CHANNEL_0;
    config.ledc_timer = LEDC_TIMER_0;
    config.pin_d0 = Y2_GPIO_NUM;
    config.pin_d1 = Y3_GPIO_NUM;
    config.pin_d2 = Y4_GPIO_NUM;
    config.pin_d3 = Y5_GPIO_NUM;
    config.pin_d4 = Y6_GPIO_NUM;
    config.pin_d5 = Y7_GPIO_NUM;
    config.pin_d6 = Y8_GPIO_NUM;
    config.pin_d7 = Y9_GPIO_NUM;
    config.pin_xclk = XCLK_GPIO_NUM;
    config.pin_pclk = PCLK_GPIO_NUM;
    config.pin_vsync = VSYNC_GPIO_NUM;
    config.pin_href = HREF_GPIO_NUM;
    config.pin_sccb_sda = SIOD_GPIO_NUM;
    config.pin_sccb_scl = SIOC_GPIO_NUM;
    config.pin_pwdn = PWDN_GPIO_NUM;
    config.pin_reset = RESET_GPIO_NUM;
    config.xclk_freq_hz = 20000000;
    config.pixel_format = PIXFORMAT_GRAYSCALE;
    config.frame_size = FRAMESIZE_QVGA;
    config.fb_count = 2;
    config.grab_mode = CAMERA_GRAB_LATEST;
    config.fb_location = CAMERA_FB_IN_PSRAM;
    config.jpeg_quality = JPEG_QUALITY;
    
    esp_err_t err = esp_camera_init(&config);
    if (err != ESP_OK) {
        Serial.printf("Camera init failed with error 0x%x\n", err);
        return false;
    }
    
    // Adjust sensor settings
    sensor_t* s = esp_camera_sensor_get();
    if (s) {
        s->set_brightness(s, 0);
        s->set_contrast(s, 0);
        s->set_saturation(s, 0);
        s->set_gainceiling(s, (gainceiling_t)GAINCEILING_4X);
        s->set_whitebal(s, 0);
        s->set_awb_gain(s, 0);
        s->set_exposure_ctrl(s, 1);
        s->set_aec2(s, 0);
        s->set_ae_level(s, 0);
        s->set_aec_value(s, 300);
        s->set_gain_ctrl(s, 1);
        s->set_agc_gain(s, 4);
    }
    
    Serial.println("Camera initialized successfully");
    return true;
}

// ============================================================
// HTTP Server Handlers
// ============================================================

/**
 * Handler for /capture - captures frame, embeds watermark, returns JPEG
 */
esp_err_t capture_handler(httpd_req_t *req) {
    unsigned long t_start = millis();
    
    // Clear watermark bits buffer
    if (watermark_bits) {
        memset(watermark_bits, 0, (TOTAL_BLOCKS + 7) / 8);
    }
    
    // Stage 1: Capture frame
    unsigned long t_capture_start = millis();
    camera_fb_t* fb = esp_camera_fb_get();
    if (!fb) {
        Serial.println("Camera capture failed");
        httpd_resp_send_500(req);
        return ESP_FAIL;
    }
    unsigned long t_capture = millis() - t_capture_start;
    
    // Stage 2: Embed watermark
    unsigned long t_embed_start = millis();
    unsigned long embed_time = embed_watermark(fb->buf);
    unsigned long t_embed = millis() - t_embed_start;
    
    // Stage 3: Compress to JPEG
    unsigned long t_jpeg_start = millis();
    uint8_t* jpeg_buf = NULL;
    size_t jpeg_len = 0;
    
    bool converted = fmt2jpg(fb->buf, fb->len, 
                             IMG_WIDTH, IMG_HEIGHT, 
                             PIXFORMAT_GRAYSCALE, 
                             JPEG_QUALITY, 
                             &jpeg_buf, &jpeg_len);
    unsigned long t_jpeg = millis() - t_jpeg_start;
    
    // Release frame buffer
    esp_camera_fb_return(fb);
    
    if (!converted || !jpeg_buf) {
        Serial.println("JPEG conversion failed");
        httpd_resp_send_500(req);
        return ESP_FAIL;
    }
    
    unsigned long t_total = millis() - t_start;
    
    // Print timing info to Serial
    Serial.println("========== TIMING ==========");
    Serial.printf("  Capture:      %5lu ms\n", t_capture);
    Serial.printf("  WM Embed:     %5lu ms\n", t_embed);
    Serial.printf("  JPEG Comp:    %5lu ms\n", t_jpeg);
    Serial.printf("  Total:        %5lu ms\n", t_total);
    Serial.printf("  JPEG size:    %5u bytes\n", jpeg_len);
    Serial.printf("  Blocks:       %5d\n", TOTAL_BLOCKS);
    Serial.println("============================");
    
    // Send JPEG response
    httpd_resp_set_type(req, "image/jpeg");
    httpd_resp_set_hdr(req, "Content-Disposition", "inline; filename=watermarked.jpg");
    httpd_resp_set_hdr(req, "X-Capture-Time", String(t_capture).c_str());
    httpd_resp_set_hdr(req, "X-Embed-Time", String(t_embed).c_str());
    httpd_resp_set_hdr(req, "X-JPEG-Time", String(t_jpeg).c_str());
    httpd_resp_set_hdr(req, "X-Total-Time", String(t_total).c_str());
    
    esp_err_t res = httpd_resp_send(req, (const char*)jpeg_buf, jpeg_len);
    
    // Free JPEG buffer
    free(jpeg_buf);
    
    return res;
}

/**
 * Handler for /info - returns system info and timing as JSON
 */
esp_err_t info_handler(httpd_req_t *req) {
    char json_response[512];
    snprintf(json_response, sizeof(json_response),
        "{"
        "\"status\":\"ready\","
        "\"resolution\":\"%dx%d\","
        "\"format\":\"grayscale\","
        "\"block_size\":%d,"
        "\"total_blocks\":%d,"
        "\"delta\":%d,"
        "\"jpeg_quality\":%d,"
        "\"coeff_pair\":\"(%d,%d)vs(%d,%d)\","
        "\"psram\":%s,"
        "\"free_heap\":%u"
        "}",
        IMG_WIDTH, IMG_HEIGHT,
        BLOCK_SIZE,
        TOTAL_BLOCKS,
        DELTA,
        JPEG_QUALITY,
        COEFF_I, COEFF_J, COEFF_K, COEFF_L,
        psramFound() ? "true" : "false",
        ESP.getFreeHeap()
    );
    
    httpd_resp_set_type(req, "application/json");
    httpd_resp_send(req, json_response, strlen(json_response));
    return ESP_OK;
}

/**
 * Handler for /watermark_bits - returns embedded watermark bits as hex
 */
esp_err_t watermark_bits_handler(httpd_req_t *req) {
    if (!watermark_bits) {
        httpd_resp_send_500(req);
        return ESP_FAIL;
    }
    
    int bits_len = (TOTAL_BLOCKS + 7) / 8;
    char* hex_response = (char*)malloc(bits_len * 2 + 1);
    if (!hex_response) {
        httpd_resp_send_500(req);
        return ESP_FAIL;
    }
    
    for (int i = 0; i < bits_len; i++) {
        sprintf(&hex_response[i * 2], "%02x", watermark_bits[i]);
    }
    hex_response[bits_len * 2] = '\0';
    
    httpd_resp_set_type(req, "text/plain");
    esp_err_t res = httpd_resp_send(req, hex_response, bits_len * 2);
    free(hex_response);
    return res;
}

/**
 * Handler for root page - simple HTML interface
 */
esp_err_t root_handler(httpd_req_t *req) {
    const char html[] = 
        "<!DOCTYPE html><html><head>"
        "<title>ESP32-CAM Watermark Auth</title>"
        "<meta charset='utf-8'>"
        "<style>"
        "body{font-family:Arial;margin:20px;background:#1a1a2e;color:#eee}"
        "h1{color:#00d4ff}button{padding:12px 24px;background:#00d4ff;"
        "color:#000;border:none;border-radius:5px;cursor:pointer;font-size:16px;margin:5px}"
        "button:hover{background:#00a8cc}img{max-width:100%;border:2px solid #333;"
        "border-radius:5px;margin:10px 0}#info{background:#16213e;padding:15px;"
        "border-radius:5px;margin:10px 0;white-space:pre;font-family:monospace}"
        ".container{max-width:800px;margin:0 auto}"
        "</style></head><body><div class='container'>"
        "<h1>&#128272; ESP32-CAM Watermark Authentication</h1>"
        "<p>Semi-fragile watermarking system for image integrity verification</p>"
        "<button onclick='capture()'>Capture &amp; Watermark</button>"
        "<button onclick='getInfo()'>System Info</button>"
        "<button onclick='getBits()'>Watermark Bits</button>"
        "<div id='info'>Ready. Click Capture to start.</div>"
        "<img id='img' style='display:none'/>"
        "<script>"
        "function capture(){"
        "  document.getElementById('info').textContent='Capturing...';"
        "  fetch('/capture').then(r=>{"
        "    let ct=r.headers.get('X-Total-Time');"
        "    let ce=r.headers.get('X-Embed-Time');"
        "    let cj=r.headers.get('X-JPEG-Time');"
        "    document.getElementById('info').textContent="
        "    'Capture: '+r.headers.get('X-Capture-Time')+'ms\\n'+ "
        "    'Embed: '+ce+'ms\\nJPEG: '+cj+'ms\\nTotal: '+ct+'ms';"
        "    return r.blob();"
        "  }).then(b=>{"
        "    let img=document.getElementById('img');"
        "    img.src=URL.createObjectURL(b);"
        "    img.style.display='block';"
        "  });"
        "}"
        "function getInfo(){fetch('/info').then(r=>r.json()).then(d=>{"
        "  document.getElementById('info').textContent=JSON.stringify(d,null,2);"
        "});}"
        "function getBits(){fetch('/watermark_bits').then(r=>r.text()).then(d=>{"
        "  document.getElementById('info').textContent='WM Bits (hex):\\n'+d;"
        "});}"
        "</script></div></body></html>";
    
    httpd_resp_set_type(req, "text/html");
    httpd_resp_send(req, html, strlen(html));
    return ESP_OK;
}

// ============================================================
// HTTP Server Setup
// ============================================================

httpd_handle_t start_webserver() {
    httpd_config_t config = HTTPD_DEFAULT_CONFIG();
    config.max_uri_handlers = 5;
    config.stack_size = 8192;
    
    httpd_handle_t server = NULL;
    if (httpd_start(&server, &config) == ESP_OK) {
        httpd_uri_t root_uri = {
            .uri = "/",
            .method = HTTP_GET,
            .handler = root_handler,
        };
        httpd_uri_t capture_uri = {
            .uri = "/capture",
            .method = HTTP_GET,
            .handler = capture_handler,
        };
        httpd_uri_t info_uri = {
            .uri = "/info",
            .method = HTTP_GET,
            .handler = info_handler,
        };
        httpd_uri_t bits_uri = {
            .uri = "/watermark_bits",
            .method = HTTP_GET,
            .handler = watermark_bits_handler,
        };
        
        httpd_register_uri_handler(server, &root_uri);
        httpd_register_uri_handler(server, &capture_uri);
        httpd_register_uri_handler(server, &info_uri);
        httpd_register_uri_handler(server, &bits_uri);
        
        Serial.println("Web server started");
        return server;
    }
    
    Serial.println("Failed to start web server");
    return NULL;
}

// ============================================================
// WiFi Setup
// ============================================================

#include <WiFi.h>

// WiFi credentials - modify these for your network
const char* WIFI_SSID = "YOUR_WIFI_SSID";
const char* WIFI_PASS = "YOUR_WIFI_PASS";

void setup_wifi() {
    WiFi.mode(WIFI_STA);
    WiFi.begin(WIFI_SSID, WIFI_PASS);
    
    Serial.print("Connecting to WiFi");
    int attempts = 0;
    while (WiFi.status() != WL_CONNECTED && attempts < 30) {
        delay(500);
        Serial.print(".");
        attempts++;
    }
    
    if (WiFi.status() == WL_CONNECTED) {
        Serial.println();
        Serial.print("Connected! IP: ");
        Serial.println(WiFi.localIP());
    } else {
        Serial.println();
        Serial.println("WiFi connection failed! Starting AP mode...");
        WiFi.mode(WIFI_AP);
        WiFi.softAP("ESP32-CAM-WM", "watermark123");
        Serial.print("AP IP: ");
        Serial.println(WiFi.softAPIP());
    }
}

// ============================================================
// Main Setup and Loop
// ============================================================

void setup() {
    Serial.begin(115200);
    Serial.println("\n========================================");
    Serial.println("ESP32-CAM Semi-Fragile Watermarking");
    Serial.println("========================================");
    
    // Check PSRAM
    if (!psramFound()) {
        Serial.println("WARNING: PSRAM not found! Performance may be limited.");
    } else {
        Serial.printf("PSRAM available: %d bytes\n", ESP.getPsramSize());
    }
    
    // Allocate watermark bits buffer
    int bits_size = (TOTAL_BLOCKS + 7) / 8;
    watermark_bits = (uint8_t*)ps_malloc(bits_size);
    if (!watermark_bits) {
        watermark_bits = (uint8_t*)malloc(bits_size);
    }
    if (watermark_bits) {
        memset(watermark_bits, 0, bits_size);
        Serial.printf("Watermark bits buffer allocated: %d bytes\n", bits_size);
    }
    
    // Initialize camera
    if (!init_camera()) {
        Serial.println("FATAL: Camera initialization failed!");
        while (1) { delay(1000); }
    }
    
    // Connect to WiFi
    setup_wifi();
    
    // Start web server
    httpd_handle_t server = start_webserver();
    if (server) {
        Serial.println("\nSystem ready!");
        Serial.println("Endpoints:");
        Serial.println("  /          - Web interface");
        Serial.println("  /capture   - Capture watermarked image (JPEG)");
        Serial.println("  /info      - System information (JSON)");
        Serial.println("  /watermark_bits - Embedded bits (hex)");
        Serial.println("\nUse verify_watermark.py on PC for verification.");
    }
}

void loop() {
    // Main loop is idle - server handles requests
    delay(100);
    
    // Optional: periodic status output
    static unsigned long last_status = 0;
    if (millis() - last_status > 60000) {
        last_status = millis();
        Serial.printf("[STATUS] Free heap: %u, PSRAM: %u, Uptime: %lus\n",
                     ESP.getFreeHeap(), ESP.getFreePsram(), millis() / 1000);
    }
}
