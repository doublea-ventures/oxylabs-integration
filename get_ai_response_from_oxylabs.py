#!/usr/bin/env python3
"""
Batch processing script for ChatGPT prompts via Oxylabs API
Reads prompts from prompts.csv and saves responses to batch_output_20250808/
"""

import csv
import json
import requests
import time
import os
import argparse
import threading
from concurrent.futures import ThreadPoolExecutor, as_completed
from datetime import datetime
from typing import Dict, List, Tuple
import sys
from dotenv import load_dotenv

# Load environment variables
load_dotenv()

# Configuration
API_URL = 'https://realtime.oxylabs.io/v1/queries'
USERNAME = os.getenv('OXYLABS_USERNAME')
PASSWORD = os.getenv('OXYLABS_PASSWORD')
CSV_FILE = 'prompts.csv'
MAX_RETRIES = 3
RETRY_DELAY = 2  # seconds

# Validate required credentials
if not USERNAME or not PASSWORD:
    print("❌ Error: Missing Oxylabs credentials!")
    print("Please set OXYLABS_USERNAME and OXYLABS_PASSWORD in your .env file")
    print("Example .env file:")
    print("OXYLABS_USERNAME=your_username")
    print("OXYLABS_PASSWORD=your_password")
    sys.exit(1)

# Supported AI sources
SUPPORTED_SOURCES = {
    'chatgpt': {
        'name': 'ChatGPT',
        'api_source': 'chatgpt',
        'folder': 'chatgpt'
    },
    'google-ai-overviews': {
        'name': 'Google AI Overviews',
        'api_source': 'google_search',  # Fixed: correct API source
        'folder': 'google-ai-overviews'
    },
    'perplexity': {
        'name': 'Perplexity',
        'api_source': 'perplexity', 
        'folder': 'perplexity'
    }
}

class BatchProcessor:
    def __init__(self, max_threads=1, output_dir='batch_output_20250808', sources=['chatgpt']):
        self.total_prompts = 0
        self.completed = 0
        self.errors = 0
        self.start_time = None
        self.max_threads = max_threads
        self.output_dir = output_dir
        self.sources = sources
        self.total_tasks = len(sources)  # Number of source-prompt combinations
        
        # Create source-specific directories and files
        self.source_dirs = {}
        self.log_files = {}
        self.summary_files = {}
        
        for source in sources:
            source_folder = SUPPORTED_SOURCES[source]['folder']
            source_dir = os.path.join(output_dir, source_folder, 'raw')
            self.source_dirs[source] = source_dir
            self.log_files[source] = os.path.join(source_dir, 'processing_log.txt')
            self.summary_files[source] = os.path.join(source_dir, 'summary_report.json')
            
            # Create directory immediately
            os.makedirs(source_dir, exist_ok=True)
        
        # Thread-safe locks
        self.log_lock = threading.Lock()
        self.counter_lock = threading.Lock()
        self.progress_lock = threading.Lock()
        
    def log_message(self, message: str, level: str = "INFO", source: str = None):
        """Thread-safe log message to both console and source-specific file"""
        timestamp = datetime.now().strftime("%Y-%m-%d %H:%M:%S")
        log_entry = f"[{timestamp}] {level}: {message}"
        
        with self.log_lock:
            print(log_entry)
            
            # Log to specific source file if provided, otherwise log to all
            log_files = [self.log_files[source]] if source else list(self.log_files.values())
            
            for log_file in log_files:
                with open(log_file, 'a', encoding='utf-8') as f:
                    f.write(log_entry + '\n')
    
    def increment_completed(self):
        """Thread-safe increment of completed counter"""
        with self.counter_lock:
            self.completed += 1
    
    def increment_errors(self):
        """Thread-safe increment of error counter"""
        with self.counter_lock:
            self.errors += 1
    
    def get_counters(self) -> Tuple[int, int]:
        """Thread-safe get current counters"""
        with self.counter_lock:
            return self.completed, self.errors
    
    def read_prompts(self) -> List[Dict]:
        """Read prompts from CSV file"""
        prompts = []
        try:
            with open(CSV_FILE, 'r', encoding='utf-8-sig') as f:
                reader = csv.DictReader(f)
                for row in reader:
                    prompts.append({
                        'id': int(row['id']),
                        'prompt': row['prompt'],
                        'tags': row['tags']
                    })
            self.log_message(f"Successfully loaded {len(prompts)} prompts from {CSV_FILE}")
            return prompts
        except Exception as e:
            self.log_message(f"Error reading {CSV_FILE}: {str(e)}", "ERROR")
            return []
    
    def make_api_request(self, prompt: str, source: str = "chatgpt") -> Tuple[bool, Dict]:
        """Make API request to Oxylabs with specified source"""
        api_source = SUPPORTED_SOURCES[source]['api_source']
        
        # Build payload based on source
        if source == 'chatgpt':
            payload = {
                "source": api_source,
                "prompt": prompt,
                "parse": True,
                "search": True,
                "geo_location": "India"
            }
        elif source == 'google-ai-overviews':
            payload = {
                "source": api_source,  # "google_search"
                "query": prompt,
                "render": "html",  # Required for AI Overviews
                "user_agent_type": "desktop",  # Required for AI Overviews
                "parse": True,
                "geo_location": "India"
            }
        elif source == 'perplexity':
            payload = {
                "source": api_source,  # "perplexity" 
                "prompt": prompt,  # Perplexity uses 'prompt', not 'query'
                "parse": True,
                "geo_location": "India"
            }
        else:
            return False, {"error": f"Unsupported source: {source}"}
        
        headers = {
            'Content-Type': 'application/json'
        }
        
        for attempt in range(MAX_RETRIES):
            try:
                response = requests.post(
                    API_URL,
                    auth=(USERNAME, PASSWORD),
                    headers=headers,
                    json=payload,
                    timeout=60
                )
                
                if response.status_code == 200:
                    return True, response.json()
                else:
                    error_msg = f"HTTP {response.status_code}: {response.text}"
                    if attempt == MAX_RETRIES - 1:
                        return False, {"error": error_msg}
                    
                    self.log_message(f"Attempt {attempt + 1} failed: {error_msg}, retrying...", "WARN")
                    time.sleep(RETRY_DELAY)
                    
            except requests.exceptions.RequestException as e:
                error_msg = f"Request exception: {str(e)}"
                if attempt == MAX_RETRIES - 1:
                    return False, {"error": error_msg}
                
                self.log_message(f"Attempt {attempt + 1} failed: {error_msg}, retrying...", "WARN")
                time.sleep(RETRY_DELAY)
        
        return False, {"error": "Max retries exceeded"}
    
    def process_single_prompt(self, task_data: Dict) -> bool:
        """Worker function to process a single prompt for a specific source"""
        prompt_data = task_data['prompt_data']
        source = task_data['source']
        
        prompt_id = prompt_data['id']
        prompt_text = prompt_data['prompt']
        source_name = SUPPORTED_SOURCES[source]['name']
        
        self.log_message(f"[{source_name}] Processing prompt {prompt_id}: {prompt_text[:50]}...", source=source)
        request_start_time = time.time()
        
        # Make API request for specific source
        success, response = self.make_api_request(prompt_text, source)
        
        if success:
            # Save response
            if self.save_response(prompt_id, prompt_data, response, request_start_time, source):
                self.increment_completed()
                self.log_message(f"✅ [{source_name}] Prompt {prompt_id} completed successfully", source=source)
                return True
            else:
                self.increment_errors()
                self.log_message(f"❌ [{source_name}] Prompt {prompt_id} failed to save", "ERROR", source=source)
                return False
        else:
            self.increment_errors()
            self.log_message(f"❌ [{source_name}] Prompt {prompt_id} API request failed: {response.get('error', 'Unknown error')}", "ERROR", source=source)
            
            # Save error response for debugging
            self.save_response(prompt_id, prompt_data, response, request_start_time, source)
            return False
    
    def save_response(self, prompt_id: int, prompt_data: Dict, api_response: Dict, request_start_time: float = None, source: str = "chatgpt"):
        """Save API response to source-specific JSON file"""
        filename = f"prompt_{prompt_id:03d}_response.json"
        source_dir = self.source_dirs[source]
        filepath = os.path.join(source_dir, filename)
        
        output_data = {
            "prompt_id": prompt_id,
            "prompt": prompt_data['prompt'],
            "tags": prompt_data['tags'],
            "source": source,
            "source_name": SUPPORTED_SOURCES[source]['name'],
            "response": api_response,
            "timestamp": datetime.now().isoformat(),
            "processing_time": time.time() - request_start_time if request_start_time else 0
        }
        
        try:
            with open(filepath, 'w', encoding='utf-8') as f:
                json.dump(output_data, f, indent=2, ensure_ascii=False)
            return True
        except Exception as e:
            self.log_message(f"Error saving response for prompt {prompt_id}: {str(e)}", "ERROR", source=source)
            return False
    
    def update_progress(self):
        """Thread-safe display current progress"""
        if self.total_prompts == 0:
            return
            
        completed, errors = self.get_counters()
        processed = completed + errors
        progress_pct = processed / self.total_prompts * 100
        elapsed_time = time.time() - self.start_time
        
        if processed > 0:
            avg_time_per_prompt = elapsed_time / processed
            remaining_prompts = self.total_prompts - processed
            eta_seconds = remaining_prompts * avg_time_per_prompt
            eta_str = f" | ETA: {int(eta_seconds//60)}m {int(eta_seconds%60)}s"
        else:
            eta_str = ""
        
        progress_msg = (f"[{self.max_threads} threads] Progress: {processed}/{self.total_prompts} "
                       f"({progress_pct:.1f}%) | ✅ {completed} | ❌ {errors}{eta_str}")
        
        with self.progress_lock:
            # Clear line and print progress
            print(f"\r{progress_msg}", end="", flush=True)
    
    def generate_summary(self):
        """Generate final summary report"""
        end_time = time.time()
        total_time = end_time - self.start_time
        
        summary = {
            "processing_summary": {
                "total_prompts": self.total_prompts,
                "completed_successfully": self.completed,
                "errors": self.errors,
                "success_rate": (self.completed / self.total_prompts * 100) if self.total_prompts > 0 else 0,
                "total_processing_time_seconds": total_time,
                "average_time_per_prompt": total_time / self.total_prompts if self.total_prompts > 0 else 0,
                "start_time": datetime.fromtimestamp(self.start_time).isoformat(),
                "end_time": datetime.fromtimestamp(end_time).isoformat()
            }
        }
        
        # Save summary for each source
        for source in self.sources:
            summary_file = self.summary_files[source]
            try:
                with open(summary_file, 'w', encoding='utf-8') as f:
                    json.dump(summary, f, indent=2, ensure_ascii=False)
                self.log_message(f"Summary report saved to {summary_file}", source=source)
            except Exception as e:
                self.log_message(f"Error saving summary report: {str(e)}", "ERROR", source=source)
        
        return summary
    
    def get_processed_prompts(self, source: str) -> set:
        """Get set of already processed prompt IDs for a specific source"""
        processed = set()
        try:
            source_dir = self.source_dirs[source]
            if os.path.exists(source_dir):
                for filename in os.listdir(source_dir):
                    if filename.startswith('prompt_') and filename.endswith('_response.json'):
                        # Extract prompt ID from filename
                        prompt_id = int(filename.split('_')[1])
                        processed.add(prompt_id)
        except Exception as e:
            self.log_message(f"Error checking processed prompts for {source}: {str(e)}", "WARN", source=source)
        return processed

    def process_all_prompts(self):
        """Main processing function with multi-source and multi-threading support"""
        self.log_message(f"Starting batch processing with {self.max_threads} thread(s)")
        self.log_message(f"Sources: {', '.join([SUPPORTED_SOURCES[s]['name'] for s in self.sources])}")
        self.start_time = time.time()
        
        # Read prompts
        prompts = self.read_prompts()
        if not prompts:
            self.log_message("No prompts to process. Exiting.", "ERROR")
            return
        
        self.total_prompts = len(prompts)
        
        # Create task list: each task is a prompt-source combination
        all_tasks = []
        total_processed = 0
        
        for source in self.sources:
            # Check for already processed prompts for this source
            processed_ids = self.get_processed_prompts(source)
            source_name = SUPPORTED_SOURCES[source]['name']
            
            if processed_ids:
                self.log_message(f"[{source_name}] Found {len(processed_ids)} already processed prompts, skipping them")
                total_processed += len(processed_ids)
            
            # Create tasks for unprocessed prompts
            unprocessed_prompts = [p for p in prompts if p['id'] not in processed_ids]
            
            for prompt_data in unprocessed_prompts:
                all_tasks.append({
                    'prompt_data': prompt_data,
                    'source': source
                })
        
        # Update completed count with already processed
        self.completed = total_processed
        
        total_tasks = len(all_tasks)
        self.log_message(f"Total tasks: {total_tasks} | Already completed: {total_processed}")
        
        if total_tasks == 0:
            self.log_message("All prompts already processed for all sources!")
            return self.generate_summary()
        
        # Start progress monitoring in a separate thread
        import threading
        def progress_monitor():
            while True:
                completed, errors = self.get_counters()
                if completed + errors >= total_tasks + total_processed:
                    break
                self.update_progress()
                time.sleep(2)  # Update every 2 seconds
        
        progress_thread = threading.Thread(target=progress_monitor, daemon=True)
        progress_thread.start()
        
        # Process tasks using ThreadPoolExecutor
        if self.max_threads == 1:
            # Single-threaded processing
            for task_data in all_tasks:
                self.process_single_prompt(task_data)
        else:
            # Multi-threaded processing
            with ThreadPoolExecutor(max_workers=self.max_threads) as executor:
                # Submit all tasks
                future_to_task = {
                    executor.submit(self.process_single_prompt, task_data): task_data 
                    for task_data in all_tasks
                }
                
                # Process completed tasks
                for future in as_completed(future_to_task):
                    task_data = future_to_task[future]
                    try:
                        result = future.result()
                    except Exception as exc:
                        self.increment_errors()
                        prompt_id = task_data['prompt_data']['id']
                        source = task_data['source']
                        self.log_message(f"❌ [{SUPPORTED_SOURCES[source]['name']}] Prompt {prompt_id} generated exception: {exc}", "ERROR")
        
        # Final progress update
        print()  # New line after progress
        
        # Generate summaries for each source
        summaries = {}
        for source in self.sources:
            summaries[source] = self.generate_summary()
        
        # Final log message
        completed, errors = self.get_counters()
        total_expected = total_tasks + total_processed
        
        self.log_message(f"Batch processing completed!")
        self.log_message(f"✅ Successfully processed: {completed}/{total_expected}")
        self.log_message(f"❌ Errors: {errors}/{total_expected}")
        
        if total_expected > 0:
            success_rate = completed / total_expected * 100
            self.log_message(f"📊 Success rate: {success_rate:.1f}%")
        
        total_time = time.time() - self.start_time
        self.log_message(f"⏱️ Total time: {total_time:.1f}s")
        
        return summaries

def parse_args():
    """Parse command line arguments"""
    parser = argparse.ArgumentParser(
        description='Batch process prompts via Oxylabs API with multi-source and parallel threading support',
        formatter_class=argparse.RawDescriptionHelpFormatter,
        epilog="""
Examples:
  python3 get_ai_response_from_oxylabs.py                                    # ChatGPT only, single-threaded
  python3 get_ai_response_from_oxylabs.py -o results_20250909 --threads 3    # Custom output folder, 3 threads
  python3 get_ai_response_from_oxylabs.py --sources all -t 5                 # All sources, 5 threads
  python3 get_ai_response_from_oxylabs.py --sources chatgpt,perplexity       # Multiple sources
  python3 get_ai_response_from_oxylabs.py --sources google-ai-overviews      # Google AI Overviews only
  
Sources Available:
  - chatgpt: OpenAI ChatGPT via Oxylabs (default)
  - google-ai-overviews: Google AI Overviews via Oxylabs
  - perplexity: Perplexity AI via Oxylabs
  - all: Process with all available sources
  
Performance Notes:
  - 1 thread:  Sequential processing (original behavior)
  - 3 threads: ~3x faster processing (recommended)
  - 5+ threads: Diminishing returns due to API rate limits
  - Max recommended: 10 threads to avoid overwhelming the API
  
Output Structure:
  <output_folder>/
  ├── chatgpt/raw/
  ├── google-ai-overviews/raw/
  └── perplexity/raw/
        """
    )
    
    parser.add_argument(
        '-o', '--output',
        type=str,
        default='batch_output_20250808',
        metavar='DIR',
        help='Output directory name (default: batch_output_20250808)'
    )
    
    parser.add_argument(
        '-s', '--sources',
        type=str,
        default='chatgpt',
        metavar='SOURCES',
        help='Comma-separated list of sources or "all" (default: chatgpt). Available: chatgpt, google-ai-overviews, perplexity'
    )
    
    parser.add_argument(
        '-t', '--threads',
        type=int,
        default=1,
        metavar='N',
        help='Number of parallel threads to use (default: 1, max recommended: 10)'
    )
    
    args = parser.parse_args()
    
    # Parse and validate sources
    if args.sources.lower() == 'all':
        args.sources = list(SUPPORTED_SOURCES.keys())
    else:
        requested_sources = [s.strip() for s in args.sources.split(',')]
        invalid_sources = [s for s in requested_sources if s not in SUPPORTED_SOURCES]
        
        if invalid_sources:
            parser.error(f"Invalid sources: {', '.join(invalid_sources)}. Available: {', '.join(SUPPORTED_SOURCES.keys())}")
        
        args.sources = requested_sources
    
    # Validate thread count
    if args.threads < 1:
        parser.error("Thread count must be at least 1")
    if args.threads > 10:
        print(f"WARNING: Using {args.threads} threads may overwhelm the API. Max recommended: 10")
    
    return args

def main():
    """Main entry point"""
    # Parse command line arguments
    args = parse_args()
    
    # Initialize processor with thread count, output directory, and sources
    processor = BatchProcessor(
        max_threads=args.threads,
        output_dir=args.output,
        sources=args.sources
    )
    
    # Start processing
    try:
        summaries = processor.process_all_prompts()
        completed, errors = processor.get_counters()
        return 0 if errors == 0 else 1
    except KeyboardInterrupt:
        processor.log_message("\nProcessing interrupted by user", "WARN")
        return 2
    except Exception as e:
        processor.log_message(f"Unexpected error: {str(e)}", "ERROR")
        return 3

if __name__ == "__main__":
    sys.exit(main())