#!/usr/bin/env python3
"""
ESP32-CAM Semi-Fragile Watermark Verification Script

This script verifies the authenticity of watermarked JPEG images
captured by the ESP32-CAM system. It extracts embedded bits from
DCT coefficients and compares them with expected content-dependent
SHA-256 based watermark bits.

Usage:
    python verify_watermark.py --url http://192.168.1.100/capture
    python verify_watermark.py --file watermarked.jpg
    python verify_watermark.py --url http://192.168.1.100/capture --output result.png

Requirements:
    pip install numpy opencv-python requests matplotlib Pillow
"""

import numpy as np
import cv2
import hashlib
import argparse
import requests
import sys
import os
import json
import time
from typing import Tuple, List, Optional

try:
    import matplotlib
    matplotlib.use('Agg')  # Use non-interactive backend for headless systems
    import matplotlib.pyplot as plt
    from matplotlib.colors import ListedColormap
    HAS_MATPLOTLIB = True
except ImportError:
    HAS_MATPLOTLIB = False
    print("Warning: matplotlib not available. Visual output will be limited.")


# ============================================================
# Configuration (must match ESP32 sketch)
# ============================================================

BLOCK_SIZE = 8
IMG_WIDTH = 320
IMG_HEIGHT = 240
BLOCKS_X = IMG_WIDTH // BLOCK_SIZE  # 40
BLOCKS_Y = IMG_HEIGHT // BLOCK_SIZE  # 30
TOTAL_BLOCKS = BLOCKS_X * BLOCKS_Y   # 1200
DELTA = 15
JPEG_QUALITY = 85
QUANT_LEVEL = 8

# DCT coefficient indices for extraction (must match ESP32)
COEFF_I = 3
COEFF_J = 2
COEFF_K = 2
COEFF_L = 3

# Secret key (must match ESP32 sketch)
SECRET_KEY = b"ESP32_AUTH_KEY_2024_SECURE"

# BER thresholds for authentication decision
BER_THRESHOLD_AUTHENTIC = 0.10   # < 10% BER = authentic
BER_THRESHOLD_SUSPICIOUS = 0.25  # 10-25% BER = suspicious
# > 25% BER = tampered


# ============================================================
# Integer DCT 8x8 Implementation (matching ESP32)
# ============================================================

def dct1d_forward(data: np.ndarray) -> np.ndarray:
    """
    1D Forward DCT on 8 elements (integer approximation matching ESP32)
    """
    data = data.astype(np.int16)
    
    # Stage 1: Butterfly operations
    s0 = data[0] + data[7]
    s1 = data[1] + data[6]
    s2 = data[2] + data[5]
    s3 = data[3] + data[4]
    s4 = data[3] - data[4]
    s5 = data[2] - data[5]
    s6 = data[1] - data[6]
    s7 = data[0] - data[7]
    
    # Stage 2
    t0 = s0 + s3
    t1 = s1 + s2
    t2 = s1 - s2
    t3 = s0 - s3
    t4 = s4 + s5
    t5 = s6 + s7
    
    # Stage 3 - rotation for odd coefficients
    r1 = ((s5 * 181) >> 8) + (((t4 - s5) * 76) >> 8)
    r2 = ((s6 * 181) >> 8) - (((t5 - s6) * 76) >> 8)
    
    # Even part
    tmp = np.zeros(8, dtype=np.int16)
    tmp[0] = (t0 + t1) >> 1
    tmp[2] = (t3 + ((t2 * 277) >> 8)) >> 1
    tmp[4] = (t0 - t1) >> 1
    tmp[6] = (t3 - ((t2 * 277) >> 8)) >> 1
    
    # Odd part
    tmp[1] = (r1 + r2 + ((s7 * 32) >> 8)) >> 1
    tmp[3] = (r1 - r2 + ((s4 * 136) >> 8)) >> 1
    tmp[5] = (r1 - r2 - ((s4 * 136) >> 8)) >> 1
    tmp[7] = (-r1 - r2 + ((s7 * 218) >> 8)) >> 1
    
    # Scale by sqrt(2/N) factors
    tmp[0] = (tmp[0] * 181) >> 8
    tmp[1] = (tmp[1] * 246) >> 8
    tmp[2] = (tmp[2] * 230) >> 8
    tmp[3] = (tmp[3] * 206) >> 8
    tmp[4] = (tmp[4] * 181) >> 8
    tmp[5] = (tmp[5] * 146) >> 8
    tmp[6] = (tmp[6] * 102) >> 8
    tmp[7] = (tmp[7] * 51) >> 8
    
    return tmp


def dct2d_forward(block: np.ndarray) -> np.ndarray:
    """
    2D Forward DCT on 8x8 block (matching ESP32 implementation)
    """
    temp = block.astype(np.int16) - 128
    
    # Apply 1D DCT to each row
    for i in range(8):
        temp[i, :] = dct1d_forward(temp[i, :])
    
    # Transpose
    temp = temp.T.copy()
    
    # Apply 1D DCT to each column (now rows after transpose)
    for i in range(8):
        temp[i, :] = dct1d_forward(temp[i, :])
    
    # Transpose back
    coeffs = temp.T.copy()
    
    return coeffs


def dct2d_forward_fast(blocks: np.ndarray) -> np.ndarray:
    """
    Vectorized 2D Forward DCT for multiple blocks using OpenCV
    This is faster and more accurate for verification purposes
    """
    # Use OpenCV's DCT which is IEEE standard
    blocks_float = blocks.astype(np.float64) - 128.0
    coeffs = cv2.dct(blocks_float)
    return coeffs


# ============================================================
# SHA-256 Watermark Bit Generation (matching ESP32)
# ============================================================

def generate_watermark_bit(block_index: int, block_avg: int) -> int:
    """
    Generate expected watermark bit for a specific block using SHA-256
    Content-dependent: uses quantized block average + secret key
    """
    # Build input matching ESP32 format
    hash_input = bytearray()
    hash_input.append((block_index >> 8) & 0xFF)
    hash_input.append(block_index & 0xFF)
    hash_input.append(block_avg // QUANT_LEVEL)  # Quantized average
    hash_input.append(QUANT_LEVEL)
    hash_input.extend(SECRET_KEY)
    
    # Compute SHA-256
    hash_digest = hashlib.sha256(bytes(hash_input)).digest()
    
    # Extract one bit from hash based on block index
    bit_pos = block_index % 256
    byte_pos = bit_pos // 8
    bit_offset = bit_pos % 8
    
    return (hash_digest[byte_pos] >> bit_offset) & 0x01


def generate_all_watermark_bits(block_averages: np.ndarray) -> np.ndarray:
    """
    Generate all expected watermark bits based on block averages
    """
    bits = np.zeros(TOTAL_BLOCKS, dtype=np.uint8)
    
    for i in range(TOTAL_BLOCKS):
        avg = int(block_averages[i])
        bits[i] = generate_watermark_bit(i, avg)
    
    return bits


# ============================================================
# Watermark Extraction from JPEG Image
# ============================================================

def extract_watermark_bits(image: np.ndarray, use_opencv_dct: bool = True) -> Tuple[np.ndarray, np.ndarray]:
    """
    Extract embedded watermark bits from DCT coefficients of 8x8 blocks
    
    Args:
        image: Grayscale image (H x W)
        use_opencv_dct: If True, use OpenCV DCT (more accurate); 
                       if False, use integer DCT matching ESP32
    
    Returns:
        extracted_bits: Array of extracted bits (0 or 1)
        block_averages: Array of block average values
    """
    h, w = image.shape
    blocks_x = w // BLOCK_SIZE
    blocks_y = h // BLOCK_SIZE
    total = blocks_x * blocks_y
    
    extracted_bits = np.zeros(total, dtype=np.uint8)
    block_averages = np.zeros(total, dtype=np.uint8)
    
    for by in range(blocks_y):
        for bx in range(blocks_x):
            block_idx = by * blocks_x + bx
            
            # Extract 8x8 block
            y_start = by * BLOCK_SIZE
            x_start = bx * BLOCK_SIZE
            block = image[y_start:y_start+BLOCK_SIZE, x_start:x_start+BLOCK_SIZE].copy()
            
            # Calculate block average
            block_averages[block_idx] = int(np.mean(block))
            
            # Forward DCT
            if use_opencv_dct:
                # OpenCV DCT (IEEE standard, more accurate)
                block_float = block.astype(np.float64) - 128.0
                coeffs = cv2.dct(block_float)
            else:
                # Integer DCT matching ESP32
                coeffs = dct2d_forward(block)
            
            # Extract bit from coefficient pair relationship
            c1 = coeffs[COEFF_I, COEFF_J]  # (3,2)
            c2 = coeffs[COEFF_K, COEFF_L]  # (2,3)
            
            # Bit is determined by the relationship between coefficients
            if c1 > c2:
                extracted_bits[block_idx] = 1
            else:
                extracted_bits[block_idx] = 0
    
    return extracted_bits, block_averages


def extract_watermark_bits_vectorized(image: np.ndarray) -> Tuple[np.ndarray, np.ndarray]:
    """
    Vectorized extraction for better performance
    """
    h, w = image.shape
    blocks_x = w // BLOCK_SIZE
    blocks_y = h // BLOCK_SIZE
    total = blocks_x * blocks_y
    
    # Reshape image into blocks
    blocks = image[:blocks_y*BLOCK_SIZE, :blocks_x*BLOCK_SIZE].copy()
    blocks = blocks.reshape(blocks_y, BLOCK_SIZE, blocks_x, BLOCK_SIZE)
    blocks = blocks.transpose(0, 2, 1, 3)  # (blocks_y, blocks_x, 8, 8)
    blocks = blocks.reshape(-1, BLOCK_SIZE, BLOCK_SIZE)  # (total, 8, 8)
    
    # Calculate block averages
    block_averages = np.mean(blocks, axis=(1, 2)).astype(np.uint8)
    
    # Apply DCT to all blocks at once using OpenCV
    blocks_float = blocks.astype(np.float64) - 128.0
    coeffs = cv2.dct(blocks_float)  # Vectorized DCT
    
    # Extract coefficients
    c1 = coeffs[:, COEFF_I, COEFF_J]
    c2 = coeffs[:, COEFF_K, COEFF_L]
    
    # Determine bits
    extracted_bits = (c1 > c2).astype(np.uint8)
    
    return extracted_bits, block_averages


# ============================================================
# BER Calculation and Authentication
# ============================================================

def calculate_ber(extracted_bits: np.ndarray, expected_bits: np.ndarray) -> float:
    """
    Calculate Bit Error Rate between extracted and expected watermark bits
    """
    assert len(extracted_bits) == len(expected_bits), \
        f"Bit length mismatch: {len(extracted_bits)} vs {len(expected_bits)}"
    
    errors = np.sum(extracted_bits != expected_bits)
    total = len(extracted_bits)
    ber = errors / total
    
    return ber


def calculate_block_errors(extracted_bits: np.ndarray, expected_bits: np.ndarray) -> np.ndarray:
    """
    Calculate per-block error map
    Returns array where 1 = error, 0 = correct
    """
    return (extracted_bits != expected_bits).astype(np.uint8)


def authenticate_image(ber: float) -> Tuple[str, str]:
    """
    Determine authentication status based on BER
    Returns (status, description)
    """
    if ber <= BER_THRESHOLD_AUTHENTIC:
        return "AUTHENTIC", f"BER={ber:.4f} ({ber*100:.2f}%) - Image is authentic"
    elif ber <= BER_THRESHOLD_SUSPICIOUS:
        return "SUSPICIOUS", f"BER={ber:.4f} ({ber*100:.2f}%) - Image may have minor alterations"
    else:
        return "TAMPERED", f"BER={ber:.4f} ({ber*100:.2f}%) - Image has been tampered with"


# ============================================================
# Visualization
# ============================================================

def visualize_authenticity_map(image: np.ndarray, block_errors: np.ndarray,
                                ber: float, status: str, output_path: str = None):
    """
    Create visualization showing authenticity map with tampered blocks highlighted
    """
    if not HAS_MATPLOTLIB:
        print("matplotlib not available, skipping visualization")
        return
    
    h, w = image.shape
    blocks_x = w // BLOCK_SIZE
    blocks_y = h // BLOCK_SIZE
    
    # Create error map overlay
    error_map = np.zeros((h, w), dtype=np.uint8)
    for by in range(blocks_y):
        for bx in range(blocks_x):
            block_idx = by * blocks_x + bx
            if block_idx < len(block_errors) and block_errors[block_idx]:
                y_start = by * BLOCK_SIZE
                x_start = bx * BLOCK_SIZE
                error_map[y_start:y_start+BLOCK_SIZE, x_start:x_start+BLOCK_SIZE] = 255
    
    # Create figure
    fig, axes = plt.subplots(2, 2, figsize=(14, 10))
    fig.suptitle(f'Watermark Verification: {status} (BER: {ber*100:.2f}%)', 
                 fontsize=14, fontweight='bold')
    
    # Original image
    axes[0, 0].imshow(image, cmap='gray')
    axes[0, 0].set_title('Received Image')
    axes[0, 0].axis('off')
    
    # Error map overlay
    overlay = np.zeros((h, w, 3), dtype=np.uint8)
    overlay[:, :, 0] = image  # Red channel = image
    overlay[:, :, 1] = image  # Green channel = image
    overlay[:, :, 2] = image  # Blue channel = image
    
    # Highlight error blocks in red
    error_mask = error_map > 0
    overlay[error_mask, 0] = 255  # Red
    overlay[error_mask, 1] = 0    # Green
    overlay[error_mask, 2] = 0    # Blue
    
    axes[0, 1].imshow(overlay)
    axes[0, 1].set_title('Authenticity Map (Red = Tampered)')
    axes[0, 1].axis('off')
    
    # Block-level error heatmap
    error_grid = block_errors[:blocks_y * blocks_x].reshape(blocks_y, blocks_x)
    cmap = ListedColormap(['green', 'red'])
    axes[1, 0].imshow(error_grid, cmap=cmap, interpolation='nearest', aspect='auto')
    axes[1, 0].set_title(f'Block Error Grid ({blocks_x}x{blocks_y})')
    axes[1, 0].set_xlabel('Block X')
    axes[1, 0].set_ylabel('Block Y')
    
    # Statistics
    total_errors = np.sum(block_errors)
    total_blocks = len(block_errors)
    axes[1, 1].axis('off')
    stats_text = f"""
Authentication Results
━━━━━━━━━━━━━━━━━━━━━━

Status: {status}
BER: {ber*100:.2f}%

Total Blocks: {total_blocks}
Error Blocks: {total_errors}
Correct Blocks: {total_blocks - total_errors}

Thresholds:
  Authentic:  < {BER_THRESHOLD_AUTHENTIC*100:.0f}% BER
  Suspicious: {BER_THRESHOLD_AUTHENTIC*100:.0f}-{BER_THRESHOLD_SUSPICIOUS*100:.0f}% BER
  Tampered:   > {BER_THRESHOLD_SUSPICIOUS*100:.0f}% BER

Parameters:
  Block Size: {BLOCK_SIZE}x{BLOCK_SIZE}
  Delta: {DELTA}
  JPEG Quality: {JPEG_QUALITY}
  Coefficients: ({COEFF_I},{COEFF_J}) vs ({COEFF_K},{COEFF_L})
"""
    axes[1, 1].text(0.1, 0.5, stats_text, fontsize=11, verticalalignment='center',
                    fontfamily='monospace',
                    bbox=dict(boxstyle='round', facecolor='wheat', alpha=0.5))
    
    plt.tight_layout()
    
    if output_path:
        plt.savefig(output_path, dpi=150, bbox_inches='tight')
        print(f"Visualization saved to: {output_path}")
    else:
        plt.savefig('verification_result.png', dpi=150, bbox_inches='tight')
        print("Visualization saved to: verification_result.png")
    
    plt.close()


def create_simple_auth_map(image: np.ndarray, block_errors: np.ndarray, output_path: str):
    """
    Create a simple OpenCV-based authenticity map (no matplotlib needed)
    """
    h, w = image.shape
    blocks_x = w // BLOCK_SIZE
    blocks_y = h // BLOCK_SIZE
    
    # Create color image
    result = cv2.cvtColor(image, cv2.COLOR_GRAY2BGR)
    
    # Draw error blocks in red
    for by in range(blocks_y):
        for bx in range(blocks_x):
            block_idx = by * blocks_x + bx
            if block_idx < len(block_errors) and block_errors[block_idx]:
                y_start = by * BLOCK_SIZE
                x_start = bx * BLOCK_SIZE
                # Fill block with semi-transparent red
                overlay = result.copy()
                cv2.rectangle(overlay, (x_start, y_start), 
                            (x_start + BLOCK_SIZE - 1, y_start + BLOCK_SIZE - 1),
                            (0, 0, 255), -1)
                cv2.addWeighted(overlay, 0.5, result, 0.5, 0, result)
                # Draw border
                cv2.rectangle(result, (x_start, y_start),
                            (x_start + BLOCK_SIZE - 1, y_start + BLOCK_SIZE - 1),
                            (0, 0, 255), 1)
    
    # Add text info
    ber = np.mean(block_errors)
    status, _ = authenticate_image(ber)
    color = (0, 255, 0) if status == "AUTHENTIC" else (0, 255, 255) if status == "SUSPICIOUS" else (0, 0, 255)
    cv2.putText(result, f"Status: {status} | BER: {ber*100:.2f}%", 
                (10, 25), cv2.FONT_HERSHEY_SIMPLEX, 0.7, color, 2)
    
    cv2.imwrite(output_path, result)
    print(f"Authenticity map saved to: {output_path}")


# ============================================================
# Image Acquisition
# ============================================================

def fetch_from_esp32(url: str, timeout: float = 10.0) -> Tuple[np.ndarray, dict]:
    """
    Fetch JPEG image from ESP32-CAM HTTP server
    Returns (image, metadata_dict)
    """
    print(f"Fetching image from: {url}")
    
    try:
        response = requests.get(url, timeout=timeout)
        response.raise_for_status()
    except requests.exceptions.RequestException as e:
        print(f"Error fetching image: {e}")
        sys.exit(1)
    
    # Parse timing headers
    metadata = {}
    for header in ['X-Capture-Time', 'X-Embed-Time', 'X-JPEG-Time', 'X-Total-Time']:
        if header in response.headers:
            metadata[header] = response.headers[header]
    
    # Decode JPEG
    nparr = np.frombuffer(response.content, np.uint8)
    image = cv2.imdecode(nparr, cv2.IMREAD_GRAYSCALE)
    
    if image is None:
        print("Error: Failed to decode JPEG image")
        sys.exit(1)
    
    print(f"Image decoded: {image.shape[1]}x{image.shape[0]}")
    print(f"Content length: {len(response.content)} bytes")
    
    if metadata:
        print("Timing metadata:")
        for k, v in metadata.items():
            print(f"  {k}: {v} ms")
    
    return image, metadata


def load_from_file(filepath: str) -> np.ndarray:
    """
    Load JPEG image from local file
    """
    print(f"Loading image from: {filepath}")
    
    image = cv2.imread(filepath, cv2.IMREAD_GRAYSCALE)
    if image is None:
        print(f"Error: Failed to load image from {filepath}")
        sys.exit(1)
    
    print(f"Image loaded: {image.shape[1]}x{image.shape[0]}")
    return image


def fetch_watermark_bits_from_esp32(base_url: str) -> Optional[np.ndarray]:
    """
    Fetch the reference watermark bits from ESP32 (if available)
    """
    try:
        bits_url = base_url.replace('/capture', '/watermark_bits')
        response = requests.get(bits_url, timeout=5.0)
        if response.status_code == 200:
            hex_str = response.text.strip()
            bits_bytes = bytes.fromhex(hex_str)
            bits = np.unpackbits(np.frombuffer(bits_bytes, dtype=np.uint8))
            print(f"Reference watermark bits fetched: {len(bits)} bits")
            return bits[:TOTAL_BLOCKS]
    except Exception as e:
        print(f"Could not fetch reference bits: {e}")
    
    return None


# ============================================================
# Main Verification Pipeline
# ============================================================

def verify_image(image: np.ndarray, reference_bits: np.ndarray = None,
                 use_opencv_dct: bool = True) -> dict:
    """
    Complete verification pipeline
    
    Returns dict with all results
    """
    results = {}
    
    print("\n" + "="*50)
    print("WATERMARK VERIFICATION")
    print("="*50)
    
    # Step 1: Extract watermark bits from image
    print("\n[1/4] Extracting watermark bits from DCT coefficients...")
    t_start = time.time()
    
    if use_opencv_dct:
        extracted_bits, block_averages = extract_watermark_bits_vectorized(image)
    else:
        extracted_bits, block_averages = extract_watermark_bits(image, use_opencv_dct=False)
    
    t_extract = time.time() - t_start
    print(f"      Extraction time: {t_extract:.3f}s")
    print(f"      Blocks processed: {len(extracted_bits)}")
    
    # Step 2: Generate expected watermark bits
    print("\n[2/4] Generating expected watermark bits (SHA-256)...")
    t_start = time.time()
    
    if reference_bits is not None:
        # Use reference bits from ESP32
        expected_bits = reference_bits
        print("      Using reference bits from ESP32")
    else:
        # Regenerate expected bits from image content
        expected_bits = generate_all_watermark_bits(block_averages)
        print("      Generated content-dependent bits from image")
    
    t_generate = time.time() - t_start
    print(f"      Generation time: {t_generate:.3f}s")
    
    # Step 3: Calculate BER
    print("\n[3/4] Calculating Bit Error Rate...")
    ber = calculate_ber(extracted_bits, expected_bits)
    block_errors = calculate_block_errors(extracted_bits, expected_bits)
    status, description = authenticate_image(ber)
    
    print(f"      BER: {ber*100:.4f}%")
    print(f"      Errors: {np.sum(block_errors)}/{len(block_errors)}")
    print(f"      Status: {status}")
    print(f"      {description}")
    
    # Step 4: Summary
    print("\n[4/4] Summary")
    print("-" * 50)
    
    results = {
        'ber': ber,
        'status': status,
        'description': description,
        'total_blocks': len(extracted_bits),
        'error_blocks': int(np.sum(block_errors)),
        'correct_blocks': int(len(block_errors) - np.sum(block_errors)),
        'extracted_bits': extracted_bits,
        'expected_bits': expected_bits,
        'block_errors': block_errors,
        'block_averages': block_averages,
    }
    
    return results


def main():
    parser = argparse.ArgumentParser(
        description='ESP32-CAM Semi-Fragile Watermark Verification',
        formatter_class=argparse.RawDescriptionHelpFormatter,
        epilog="""
Examples:
  %(prog)s --url http://192.168.1.100/capture
  %(prog)s --file watermarked.jpg --output result.png
  %(prog)s --url http://192.168.1.100/capture --no-visual
  %(prog)s --file tampered.jpg --integer-dct
        """
    )
    
    input_group = parser.add_mutually_exclusive_group(required=True)
    input_group.add_argument('--url', type=str, 
                            help='URL to fetch JPEG from ESP32-CAM (e.g., http://192.168.1.100/capture)')
    input_group.add_argument('--file', type=str,
                            help='Path to local JPEG file to verify')
    
    parser.add_argument('--output', '-o', type=str, default='verification_result.png',
                       help='Output path for visualization (default: verification_result.png)')
    parser.add_argument('--no-visual', action='store_true',
                       help='Skip visualization generation')
    parser.add_argument('--integer-dct', action='store_true',
                       help='Use integer DCT matching ESP32 (default: OpenCV DCT)')
    parser.add_argument('--save-image', type=str,
                       help='Save the received image to file')
    parser.add_argument('--json-output', type=str,
                       help='Save results as JSON to file')
    parser.add_argument('--timeout', type=float, default=10.0,
                       help='HTTP request timeout in seconds (default: 10)')
    
    args = parser.parse_args()
    
    # Acquire image
    reference_bits = None
    
    if args.url:
        image, metadata = fetch_from_esp32(args.url, args.timeout)
        
        # Try to fetch reference bits from ESP32
        reference_bits = fetch_watermark_bits_from_esp32(args.url)
    else:
        image = load_from_file(args.file)
    
    # Save image if requested
    if args.save_image:
        cv2.imwrite(args.save_image, image)
        print(f"Image saved to: {args.save_image}")
    
    # Run verification
    results = verify_image(image, reference_bits, use_opencv_dct=not args.integer_dct)
    
    # Generate visualization
    if not args.no_visual:
        if HAS_MATPLOTLIB:
            visualize_authenticity_map(
                image, results['block_errors'], 
                results['ber'], results['status'],
                args.output
            )
        else:
            # Fallback to OpenCV visualization
            create_simple_auth_map(image, results['block_errors'], args.output)
    
    # Save JSON results if requested
    if args.json_output:
        json_results = {
            'ber': results['ber'],
            'status': results['status'],
            'description': results['description'],
            'total_blocks': results['total_blocks'],
            'error_blocks': results['error_blocks'],
            'correct_blocks': results['correct_blocks'],
        }
        with open(args.json_output, 'w') as f:
            json.dump(json_results, f, indent=2)
        print(f"JSON results saved to: {args.json_output}")
    
    # Print final verdict
    print("\n" + "="*50)
    if results['status'] == "AUTHENTIC":
        print("✓ IMAGE IS AUTHENTIC")
    elif results['status'] == "SUSPICIOUS":
        print("⚠ IMAGE IS SUSPICIOUS - Minor alterations detected")
    else:
        print("✗ IMAGE IS TAMPERED - Integrity compromised")
    print("="*50)
    
    # Exit with appropriate code
    if results['status'] == "TAMPERED":
        sys.exit(2)
    elif results['status'] == "SUSPICIOUS":
        sys.exit(1)
    else:
        sys.exit(0)


if __name__ == '__main__':
    main()
