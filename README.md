# Oxylabs Integration

A comprehensive toolkit for collecting and processing AI responses through the Oxylabs API. This project enables batch processing of prompts across multiple AI sources including ChatGPT, Google AI Overviews, and Perplexity.

## Overview

This integration provides a complete workflow for:
- **Batch Processing**: Submit multiple prompts to AI services via Oxylabs API
- **Multi-Source Support**: ChatGPT, Google AI Overviews, and Perplexity
- **Response Processing**: Extract and format AI responses with proper citation handling
- **Progress Tracking**: Monitor batch processing status and completion rates
- **Flexible Output**: Multiple output formats and processing options

## Project Structure

```
oxylabs-integration/
├── get_ai_response_from_oxylabs.py  # Main batch processing script
├── process_oxylabs_response.js      # Individual response processor
├── process_all_responses.js         # Batch response processor
├── check_status.py                  # Progress monitoring utility
├── prompts.csv                      # Input prompts with metadata
├── README.md                        # This file
├── CLAUDE.md                        # Claude Code configuration
└── .claude/                         # Claude Code project settings
```

## Features

### Supported AI Sources
- **ChatGPT**: OpenAI's conversational AI with markdown/JSON output
- **Google AI Overviews**: Google's AI-powered search summaries
- **Perplexity**: AI-powered research and question answering

### Key Capabilities
- Multi-threaded batch processing
- Automatic retry logic with exponential backoff
- Progress tracking and status reporting
- Flexible response parsing and formatting
- Citation extraction and reference handling
- Multiple output formats (JSON, Markdown, Text)

## Installation

### Prerequisites
- Python 3.7+
- Node.js 16+
- Oxylabs API credentials

### Dependencies

**Python:**
```bash
pip install requests python-dotenv
```

**Node.js:**
```bash
npm install fs path
```

## Configuration

### API Credentials
Create a `.env` file in the project root with your Oxylabs credentials:
```bash
OXYLABS_USERNAME=your_oxylabs_username
OXYLABS_PASSWORD=your_oxylabs_password
```

**Important**: The `.env` file is excluded from git to keep your credentials secure.

### Input Data
Format your prompts in `prompts.csv`:
```csv
id,prompt,tags
1,"Your question here","[tag1,tag2,tag3]"
```

## Usage

### 1. Batch Processing
Process all prompts through multiple AI sources:

```bash
# Process with ChatGPT (default)
python3 get_ai_response_from_oxylabs.py

# Process with specific AI source
python3 get_ai_response_from_oxylabs.py --sources chatgpt

# Process with multiple sources
python3 get_ai_response_from_oxylabs.py --sources chatgpt,perplexity

# Multi-threaded processing
python3 get_ai_response_from_oxylabs.py --threads 3
```

**Options:**
- `--sources`: Comma-separated list of AI sources (`chatgpt`, `google-ai-overviews`, `perplexity`)
- `--threads`: Number of concurrent processing threads (default: 1)
- `--resume`: Resume processing from where it left off
- `--start`: Start processing from specific prompt ID

### 2. Progress Monitoring
Check processing status:

```bash
python3 check_status.py
```

Output example:
```
📊 Batch Processing Status
========================================
✅ Completed: 45/100 (45.0%)
⏳ Remaining: 55
📁 Output directory: batch_output_20250808
```

### 3. Response Processing

#### Process Individual Response
```bash
# Auto-detect source and process
node process_oxylabs_response.js response.json

# Specify source explicitly
node process_oxylabs_response.js response.json --source chatgpt

# Choose content extraction method (ChatGPT only)
node process_oxylabs_response.js response.json --read-node markdown
```

#### Process All Responses
```bash
# Process all responses in output directory
node process_all_responses.js

# Process specific source responses
node process_all_responses.js --source chatgpt
```

## Output Structure

### Batch Processing Output
```
batch_output_20250808/
├── chatgpt/
│   ├── prompt_1_response.json
│   ├── prompt_2_response.json
│   └── ...
├── google-ai-overviews/
│   └── ...
└── perplexity/
    └── ...
```

### Response Processing Output
```
processed_responses/
├── chatgpt/
│   ├── prompt_1_processed.json
│   ├── prompt_1_content.md
│   └── ...
├── summaries/
│   ├── chatgpt_summary.json
│   └── processing_log.txt
```

## API Reference

### BatchProcessor Class
The main processing engine with the following methods:

```python
processor = BatchProcessor(
    max_threads=1,           # Concurrent threads
    output_dir='batch_output_20250808',  # Output directory
    sources=['chatgpt']      # AI sources to use
)

# Process prompts from CSV
processor.process_csv(csv_file, start_id=1)
```

### Response Processing Options

**ChatGPT Responses:**
- `--read-node json`: Process structured JSON output
- `--read-node markdown`: Process formatted markdown (default)
- `--read-node text`: Extract plain text only

**All Sources:**
- `--source auto`: Auto-detect source type
- Source-specific processing optimizations

## Error Handling

- **Automatic Retries**: Up to 3 retries with exponential backoff
- **Partial Failure Recovery**: Resume processing from last successful prompt
- **Comprehensive Logging**: Detailed error logs and processing status
- **Graceful Degradation**: Continue processing despite individual failures

## Performance

- **Concurrent Processing**: Multi-threaded execution for faster batch processing
- **Memory Efficient**: Streaming JSON processing for large responses
- **Progress Tracking**: Real-time status updates and completion estimates
- **Resumable Operations**: Resume interrupted batch processing

## Troubleshooting

### Common Issues

1. **API Authentication Errors**
   - Verify Oxylabs credentials in configuration
   - Check account status and API limits

2. **Rate Limiting**
   - Reduce thread count with `--threads 1`
   - Increase delays in retry logic

3. **Memory Issues**
   - Process responses in smaller batches
   - Use streaming processing for large datasets

4. **Network Timeouts**
   - Check network connectivity
   - Increase timeout values in configuration

## Contributing

1. Fork the repository
2. Create feature branch (`git checkout -b feature/amazing-feature`)
3. Commit changes (`git commit -m 'Add amazing feature'`)
4. Push to branch (`git push origin feature/amazing-feature`)
5. Open Pull Request

## License

This project is licensed under the MIT License - see the LICENSE file for details.

## Support

For support and questions:
- Create an issue in the GitHub repository
- Check existing issues for common solutions
- Review the troubleshooting section above