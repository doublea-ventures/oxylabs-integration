# Claude Code Configuration - Oxylabs Integration

Project-specific Claude Code configuration for the Oxylabs Integration toolkit.

## Project Overview

This project provides a complete AI response collection and processing system using the Oxylabs API. The codebase includes Python batch processing scripts and Node.js response processors for multiple AI sources.

## Development Standards

### Code Style
- **Python**: Follow PEP 8 standards, use type hints where applicable
- **JavaScript**: Use modern ES6+ syntax, consistent formatting
- **Documentation**: Comprehensive inline comments and docstrings
- **Error Handling**: Robust error handling with proper logging

### File Organization
- **Scripts**: Executable scripts with shebang lines
- **Configuration**: Centralized config in script headers
- **Output**: Organized by date and AI source
- **Logs**: Detailed logging for debugging and monitoring

## Key Components

### Python Scripts
- `get_ai_response_from_oxylabs.py`: Main batch processor with multi-threading
- `check_status.py`: Progress monitoring and status reporting
- Configuration includes API credentials and retry logic

### JavaScript Processors
- `process_oxylabs_response.js`: Universal response processor
- `process_all_responses.js`: Batch processing utility
- Supports multiple AI sources with auto-detection

### Data Files
- `prompts.csv`: Input data with structured prompt format
- Organized output directories by date and source

## Testing and Validation

### Manual Testing
- Test individual prompt processing before batch runs
- Verify response parsing for each AI source
- Check output format consistency

### Error Scenarios
- API authentication failures
- Network timeouts and retries
- Malformed response handling
- Partial batch processing recovery

## Security Considerations

### API Credentials
- Store credentials securely (consider environment variables)
- Never commit credentials to version control
- Rotate credentials regularly

### Data Handling
- Sanitize input prompts for special characters
- Validate JSON response structures
- Handle sensitive data appropriately

## Performance Guidelines

### Batch Processing
- Use conservative thread counts (1-3) to avoid rate limits
- Implement exponential backoff for retries
- Monitor API usage and costs

### Memory Management
- Process large response files in streaming mode
- Clean up temporary files after processing
- Monitor disk space usage

## Development Workflow

### Local Development
1. Test with small prompt batches first
2. Verify API connectivity and authentication
3. Check output format before large batches
4. Monitor processing logs for errors

### Production Usage
1. Validate input CSV format
2. Set appropriate thread limits
3. Monitor batch processing status
4. Implement proper error recovery

## Common Commands

### Development Testing
```bash
# Test single prompt processing
python3 get_ai_response_from_oxylabs.py --start 1 --sources chatgpt

# Check processing status
python3 check_status.py

# Process single response file
node process_oxylabs_response.js test_response.json --source chatgpt
```

### Production Batch Processing
```bash
# Full batch processing
python3 get_ai_response_from_oxylabs.py --sources chatgpt,perplexity --threads 2

# Process all collected responses
node process_all_responses.js
```

## Troubleshooting

### Common Issues
- **API Rate Limits**: Reduce thread count, increase delays
- **Network Timeouts**: Check connectivity, increase timeout values
- **Malformed Responses**: Verify API source compatibility
- **Memory Issues**: Process in smaller batches

### Debug Mode
- Enable verbose logging in scripts
- Use single-threaded processing for debugging
- Test with minimal prompt sets first

## Integration Notes

### Claude Code Integration
- This project works well with Claude Code's file reading and analysis capabilities
- Use Claude Code for response analysis and content extraction
- Leverage Claude Code for batch processing optimization

### External Dependencies
- Minimal external dependencies (requests for Python, built-in Node.js modules)
- No complex build processes required
- Portable across different environments

## Future Enhancements

### Planned Features
- Environment variable configuration
- Enhanced error reporting and analytics
- Response quality scoring
- Automated response validation

### Optimization Opportunities
- Implement response caching
- Add parallel processing for response parsing
- Enhance retry logic with adaptive delays
- Add comprehensive test suite