#!/usr/bin/env python3
"""
Quick status check for batch processing
"""

import os
import csv

def check_status():
    # Count processed files
    output_dir = 'batch_output_20250808'
    processed_files = []
    
    if os.path.exists(output_dir):
        for filename in os.listdir(output_dir):
            if filename.startswith('prompt_') and filename.endswith('_response.json'):
                processed_files.append(filename)
    
    processed_files.sort()
    processed_count = len(processed_files)
    
    # Read total prompts
    total_prompts = 0
    if os.path.exists('prompts.csv'):
        with open('prompts.csv', 'r', encoding='utf-8-sig') as f:
            reader = csv.DictReader(f)
            total_prompts = sum(1 for _ in reader)
    
    # Calculate stats
    completion_rate = (processed_count / total_prompts * 100) if total_prompts > 0 else 0
    remaining = total_prompts - processed_count
    
    print(f"📊 Batch Processing Status")
    print(f"=" * 40)
    print(f"✅ Completed: {processed_count}/{total_prompts} ({completion_rate:.1f}%)")
    print(f"⏳ Remaining: {remaining}")
    print(f"📁 Output directory: {output_dir}")
    print(f"")
    
    if processed_count > 0:
        print(f"📋 Successfully processed prompts:")
        for i, filename in enumerate(processed_files[:10]):  # Show first 10
            prompt_id = filename.split('_')[1]
            print(f"   {i+1}. Prompt {prompt_id}")
        if len(processed_files) > 10:
            print(f"   ... and {len(processed_files) - 10} more")
    
    if remaining > 0:
        print(f"\n🚀 To continue processing remaining {remaining} prompts:")
        print(f"   python3 get_ai_response_from_oxylabs.py")
    else:
        print(f"\n🎉 All prompts have been processed!")
    
    return processed_count, total_prompts

if __name__ == "__main__":
    check_status()