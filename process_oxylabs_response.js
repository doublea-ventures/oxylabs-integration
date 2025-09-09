#!/usr/bin/env node

const fs = require('fs');
const path = require('path');

/**
 * Universal CLI Processor for Oxylabs Responses
 * Supports: ChatGPT, Google AI Overviews, Perplexity
 * Usage: node process_oxylabs_response.js <input.json> [--source auto|chatgpt|google|perplexity] [--read-node json|markdown|text]
 */

// ============================================================================
// COMMON UTILITIES
// ============================================================================

/**
 * Display help information
 */
function showHelp() {
    console.log(`Usage: node process_oxylabs_response.js <input.json> [OPTIONS]

Options:
  --source, -s       Select response source type:
                     auto       - Auto-detect source type (default)
                     chatgpt    - Process ChatGPT responses
                     google     - Process Google AI Overviews responses
                     perplexity - Process Perplexity responses
  --read-node, -r    Select content extraction method (ChatGPT only):
                     json     - Read structured markdown_json and process with reference citations
                     markdown - Read pre-formatted markdown_text with reference citations (default)
                     text     - Read plain response_text without formatting
  --help, -h         Show this help message

Examples:
  node process_oxylabs_response.js data.json                           # Auto-detect source
  node process_oxylabs_response.js data.json --source chatgpt          # Force ChatGPT processing
  node process_oxylabs_response.js data.json --source google           # Force Google AI processing  
  node process_oxylabs_response.js data.json --source perplexity       # Force Perplexity processing
  node process_oxylabs_response.js data.json --read-node json          # ChatGPT with JSON mode
  node process_oxylabs_response.js data.json -s chatgpt -r text        # ChatGPT text mode`);
}

/**
 * Parse command line arguments
 */
function parseArguments() {
    const args = process.argv.slice(2);
    const result = {
        inputFile: null,
        source: 'auto',
        readNode: 'markdown'
    };

    for (let i = 0; i < args.length; i++) {
        const arg = args[i];
        
        if (arg === '--help' || arg === '-h') {
            showHelp();
            process.exit(0);
        } else if (arg === '--source' || arg === '-s') {
            if (i + 1 >= args.length) {
                console.error('Error: --source requires a value (auto|chatgpt|google|perplexity)');
                process.exit(1);
            }
            const sourceValue = args[i + 1];
            if (!['auto', 'chatgpt', 'google', 'perplexity'].includes(sourceValue)) {
                console.error('Error: --source must be one of: auto, chatgpt, google, perplexity');
                process.exit(1);
            }
            result.source = sourceValue;
            i++; // Skip the next argument
        } else if (arg === '--read-node' || arg === '-r') {
            if (i + 1 >= args.length) {
                console.error('Error: --read-node requires a value (json|markdown|text)');
                process.exit(1);
            }
            const nodeValue = args[i + 1];
            if (!['json', 'markdown', 'text'].includes(nodeValue)) {
                console.error('Error: --read-node must be one of: json, markdown, text');
                process.exit(1);
            }
            result.readNode = nodeValue;
            i++; // Skip the next argument
        } else if (!result.inputFile) {
            result.inputFile = arg;
        } else {
            console.error(`Error: Unknown argument '${arg}'`);
            process.exit(1);
        }
    }

    if (!result.inputFile) {
        console.error('Error: Input file is required');
        showHelp();
        process.exit(1);
    }

    return result;
}

/**
 * Validate file existence and parse JSON
 */
function validateAndParseFile(filePath) {
    if (!fs.existsSync(filePath)) {
        throw new Error(`File '${filePath}' not found`);
    }
    
    try {
        return JSON.parse(fs.readFileSync(filePath, 'utf8'));
    } catch (error) {
        throw new Error(`Invalid JSON in file '${filePath}': ${error.message}`);
    }
}

/**
 * Normalize sources from different formats to common structure
 */
function normalizeSources(sources, sourceType) {
    if (!Array.isArray(sources)) return [];
    
    return sources.map((source, index) => {
        switch (sourceType) {
            case 'chatgpt':
                return {
                    index: index + 1,
                    url: source.url,
                    title: source.title,
                    source_name: source.text,
                    description: source.description
                };
            case 'google':
                return {
                    index: index + 1,
                    url: source.url,
                    title: source.title,
                    source_name: source.source,
                    description: source.description
                };
            case 'perplexity':
                return {
                    index: index + 1,
                    url: source.url,
                    title: source.title,
                    source_name: source.source,
                    description: source.description || ''
                };
            default:
                return {
                    index: index + 1,
                    url: source.url || '',
                    title: source.title || '',
                    source_name: source.source_name || source.text || source.source || '',
                    description: source.description || ''
                };
        }
    });
}

/**
 * Generate reference definitions for markdown
 */
function generateReferenceDefinitions(sources) {
    if (!Array.isArray(sources) || sources.length === 0) return '';
    
    let references = '\n';
    sources.forEach(source => {
        references += `[${source.index}]: ${source.url} "${source.title}"\n`;
    });
    references += '\n';
    return references;
}

/**
 * Build markdown document from common intermediate format
 */
function buildMarkdownDocument(title, content, sources) {
    let markdown = '';
    
    // Add title if provided
    if (title) {
        markdown += `# ${title}\n\n`;
    }
    
    // Add main content
    markdown += content;
    
    // Add reference definitions
    if (sources && sources.length > 0) {
        markdown += generateReferenceDefinitions(sources);
    }
    
    return markdown;
}

/**
 * Detect source type from data structure
 */
function detectSource(data) {
    // Check for explicit source field
    if (data.source) {
        if (data.source === 'google-ai-overviews') return 'google';
        if (data.source === 'chatgpt') return 'chatgpt';
        if (data.source === 'perplexity') return 'perplexity';
    }
    
    // Check for ChatGPT structure patterns
    if (data.results && data.results[0] && data.results[0].content) {
        const content = data.results[0].content;
        if (content.citations || content.markdown_json || content.markdown_text || content.response_text) {
            return 'chatgpt';
        }
    }
    
    // Check for alternative ChatGPT structure (response.results format)
    if (data.response && data.response.results && data.response.results[0] && data.response.results[0].content) {
        const content = data.response.results[0].content;
        if (content.markdown_text || content.response_text) {
            return 'chatgpt';
        }
    }
    
    // Check for Google AI structure patterns
    if (data.response && data.response.results && data.response.results[0]) {
        const content = data.response.results[0].content;
        if (content && content.results && content.results.ai_overviews) {
            return 'google';
        }
    }
    
    // Check for Perplexity structure patterns
    if (data.response && data.response.results && data.response.results[0]) {
        const content = data.response.results[0].content;
        if (content && (content.answer_results || content.answer_results_md || content.top_sources)) {
            return 'perplexity';
        }
    }
    
    // Fallback detection for Google AI
    if (data.prompt && data.source && data.response) {
        return 'google';
    }
    
    throw new Error('Unable to detect response source type. Please specify --source parameter.');
}

// ============================================================================
// SOURCE-SPECIFIC PROCESSORS
// ============================================================================

function main() {
    const { inputFile, source, readNode } = parseArguments();
    
    try {
        // Validate and parse input file
        const jsonData = validateAndParseFile(inputFile);
        
        // Detect or use specified source type
        const detectedSource = source === 'auto' ? detectSource(jsonData) : source;
        
        // Validate read-node compatibility
        if (readNode !== 'markdown' && (detectedSource === 'google' || detectedSource === 'perplexity')) {
            console.error('Error: --read-node option is only supported for ChatGPT responses');
            process.exit(1);
        }
        
        // Process based on detected source
        let result;
        switch (detectedSource) {
            case 'chatgpt':
                result = processChatGPTResponse(jsonData, readNode);
                break;
            case 'google':
                result = processGoogleAIResponse(jsonData);
                break;
            case 'perplexity':
                result = processPerplexityResponse(jsonData);
                break;
            default:
                throw new Error(`Unsupported source type: ${detectedSource}`);
        }
        
        // Build and output markdown document
        const markdown = buildMarkdownDocument(result.title, result.content, result.sources);
        console.log(markdown);
        
    } catch (error) {
        console.error(`Error processing file: ${error.message}`);
        process.exit(1);
    }
}

/**
 * Process ChatGPT response and return common intermediate format
 */
function processChatGPTResponse(data, readNode) {
    let result, content, prompt;
    
    // Handle different ChatGPT response structures
    if (data.results && data.results[0] && data.results[0].content) {
        // Original structure: data.results[0].content
        result = data.results[0];
        content = result.content;
        prompt = content.prompt || '';
    } else if (data.response && data.response.results && data.response.results[0] && data.response.results[0].content) {
        // Alternative structure: data.response.results[0].content
        result = data.response.results[0];
        content = result.content;
        prompt = data.prompt || content.prompt || '';
    } else {
        throw new Error('Invalid ChatGPT response structure');
    }

    const citations = content.citations || [];

    // Normalize citations to common format
    const sources = normalizeSources(citations, 'chatgpt');

    switch (readNode) {
        case 'json':
            return {
                title: prompt,
                content: extractFromMarkdownJson(content, sources),
                sources: sources
            };
        case 'markdown':
            return {
                title: prompt,
                content: content.markdown_text || '',
                sources: sources
            };
        case 'text':
            return {
                title: prompt,
                content: content.response_text || '',
                sources: sources
            };
        default:
            throw new Error(`Unsupported read node: ${readNode}`);
    }
}

/**
 * Extract content from markdown_json structure
 */
function extractFromMarkdownJson(content, sources) {
    const markdownJson = content.markdown_json || [];
    
    // Create citation map for processing
    const citationMap = {
        citations: sources.filter(s => s.section !== 'more'),
        more: sources.filter(s => s.section === 'more'),
        urlToIndex: new Map()
    };
    
    sources.forEach(source => {
        citationMap.urlToIndex.set(source.url, source.index);
    });
    
    // Convert markdown_json to markdown string with reference integration
    const markdownContent = convertMarkdownJsonToString(markdownJson, citationMap);
    
    return markdownContent;
}

/**
 * Process Google AI Overviews response and return common intermediate format
 */
function processGoogleAIResponse(data) {
    const prompt = data.prompt || '';
    const response = data.response;
    
    if (!response || !response.results || !response.results[0]) {
        throw new Error('Invalid Google AI response structure');
    }
    
    const results = response.results[0].content.results;
    const aiOverviews = results.ai_overviews;
    
    if (!aiOverviews || aiOverviews.length === 0) {
        throw new Error('No AI overviews found in Google response');
    }
    
    const overview = aiOverviews[0];
    let content = '';
    
    // Extract answer text
    if (overview.answer_text && Array.isArray(overview.answer_text)) {
        overview.answer_text.forEach(answer => {
            if (answer.text && Array.isArray(answer.text)) {
                content += answer.text.join('\n\n') + '\n\n';
            }
        });
    }
    
    // Extract bullet lists
    if (overview.bullet_list && Array.isArray(overview.bullet_list)) {
        overview.bullet_list.forEach(list => {
            if (list.list_title) {
                content += `### ${list.list_title}\n\n`;
            }
            
            if (list.points && Array.isArray(list.points)) {
                list.points.forEach(point => {
                    content += `- ${point}\n`;
                });
                content += '\n';
            }
        });
    }
    
    // Extract and normalize sources from source_panel
    let sources = [];
    if (overview.source_panel && overview.source_panel.items) {
        sources = normalizeSources(overview.source_panel.items, 'google');
    }
    
    return {
        title: prompt,
        content: content.trim(),
        sources: sources
    };
}

/**
 * Process Perplexity response and return common intermediate format
 */
function processPerplexityResponse(data) {
    const prompt = data.prompt || '';
    const response = data.response;
    
    if (!response || !response.results || !response.results[0]) {
        throw new Error('Invalid Perplexity response structure');
    }
    
    const content = response.results[0].content;
    
    if (!content) {
        throw new Error('No content found in Perplexity response');
    }
    
    // Extract pre-formatted markdown content
    let markdownContent = '';
    if (content.answer_results_md) {
        markdownContent = content.answer_results_md;
    } else {
        throw new Error('No answer_results_md found in Perplexity response');
    }
    
    // Perplexity already includes complete citations in answer_results_md
    // No need to add additional reference definitions
    let sources = [];
    
    return {
        title: prompt,
        content: markdownContent.trim(),
        sources: sources
    };
}

/**
 * Parse citations into organized data structure
 */
function parseCitations(citations) {
    const citationMap = {
        citations: [],
        more: [],
        urlToIndex: new Map()
    };

    citations.forEach((citation, index) => {
        const citationData = {
            index: index + 1,
            url: citation.url,
            title: citation.title,
            text: citation.text,
            description: citation.description,
            section: citation.section
        };

        if (citation.section === 'more') {
            citationMap.more.push(citationData);
        } else {
            citationMap.citations.push(citationData);
        }

        citationMap.urlToIndex.set(citation.url, citationData.index);
    });

    return citationMap;
}

/**
 * Convert markdown_json array to markdown string
 */
function convertMarkdownJsonToString(markdownJson, citationMap) {
    // Add citation tracking for references
    const context = {
        citationMap: citationMap,
        usedCitations: new Set(),
        referenceCounter: 1
    };
    
    return markdownJson.map(element => processMarkdownElement(element, context)).join('');
}

/**
 * Process individual markdown element
 */
function processMarkdownElement(element, context) {
    switch (element.type) {
        case 'blank_line':
            return '\n';
            
        case 'paragraph':
            return processChildren(element.children, context) + addContextualReferences(element, context) + '\n\n';
            
        case 'heading':
            const level = element.attrs?.level || 1;
            const headingPrefix = '#'.repeat(level);
            return `${headingPrefix} ${processChildren(element.children, context)}\n\n`;
            
        case 'list':
            return processListItems(element.children, context) + '\n';
            
        case 'list_item':
            return `- ${processChildren(element.children, context)}${addContextualReferences(element, context)}\n`;
            
        case 'thematic_break':
            return '---\n\n';
            
        case 'text':
            return element.raw || '';
            
        case 'strong':
            return `**${processChildren(element.children, context)}**`;
            
        case 'emphasis':
            return `*${processChildren(element.children, context)}*`;
            
        case 'code':
            return `\`${element.raw || ''}\``;
            
        case 'code_block':
            const language = element.attrs?.language || '';
            return `\`\`\`${language}\n${element.raw || ''}\n\`\`\`\n\n`;
            
        default:
            // Handle unknown elements gracefully
            if (element.children) {
                return processChildren(element.children, context);
            }
            return element.raw || '';
    }
}

/**
 * Process children elements
 */
function processChildren(children, context) {
    if (!Array.isArray(children)) return '';
    return children.map(child => processMarkdownElement(child, context)).join('');
}

/**
 * Process list items with proper formatting
 */
function processListItems(items, context) {
    if (!Array.isArray(items)) return '';
    return items.map(item => processMarkdownElement(item, context)).join('');
}

/**
 * Add contextual references based on content
 */
function addContextualReferences(element, context) {
    if (!context || !context.citationMap) return '';
    
    const text = extractTextFromElement(element);
    if (!text) return '';
    
    let references = '';
    const foundSources = [];
    
    // Look for citation patterns in the text content
    const citationKeywords = [
        'Bgauss', 'Escooter Solution', 'Best Gaddi', 'HT Auto', 'Priyanka Resort',
        'Accio', 'The Economic Times', 'EVMechanica', 'komaki', 'The Times of India',
        'EcoReco Scooter', 'Lectrix EV', 'Wikipedia', 'Bounce Infinity', 'Reddit',
        'Cinco Días', 'Ather Rizta', 'Ultraviolette Tesseract', 'The Sun'
    ];
    
    // Add references for matching citations
    citationKeywords.forEach(keyword => {
        if (text.includes(keyword) || text.toLowerCase().includes(keyword.toLowerCase())) {
            // Find matching citation
            const allCitations = [...context.citationMap.citations, ...context.citationMap.more];
            const matchingCitation = allCitations.find(citation => 
                citation.text === keyword || citation.title.includes(keyword)
            );
            
            if (matchingCitation && !context.usedCitations.has(matchingCitation.index)) {
                foundSources.push(`[${matchingCitation.text}][${context.referenceCounter}]`);
                context.usedCitations.add(matchingCitation.index);
                context.referenceCounter++;
            }
        }
    });
    
    // Format references like: (Source1, Source2, Source3)
    if (foundSources.length > 0) {
        references = ` (${foundSources.join(', ')})`;
    }
    
    return references;
}

/**
 * Extract text content from element recursively
 */
function extractTextFromElement(element) {
    if (!element) return '';
    
    if (element.type === 'text') {
        return element.raw || '';
    }
    
    if (element.children && Array.isArray(element.children)) {
        return element.children.map(child => extractTextFromElement(child)).join('');
    }
    
    return '';
}

/**
 * Build complete markdown document with references
 */
function buildMarkdownDocumentWithReferences(prompt, content, citationMap) {
    let markdown = '';
    
    // Add original prompt as title
    if (prompt) {
        markdown += `# ${prompt}\n\n`;
    }
    
    // Add main content
    markdown += content;
    
    // Add reference definitions
    if (citationMap.citations.length > 0 || citationMap.more.length > 0) {
        markdown += generateCitationMapReferences(citationMap);
    }
    
    return markdown;
}

/**
 * Generate reference definitions for citation map (legacy function)
 */
function generateCitationMapReferences(citationMap) {
    let references = '\n';
    let referenceNumber = 1;
    
    // Add primary citations as references
    citationMap.citations.forEach(citation => {
        references += `[${referenceNumber}]: ${citation.url} "${citation.title}"\n`;
        referenceNumber++;
    });
    
    // Add additional sources as references
    citationMap.more.forEach(citation => {
        references += `[${referenceNumber}]: ${citation.url} "${citation.title}"\n`;
        referenceNumber++;
    });
    
    references += '\n';
    return references;
}

// Run the CLI
if (require.main === module) {
    main();
}

module.exports = { 
    processChatGPTResponse, 
    processGoogleAIResponse, 
    processPerplexityResponse,
    detectSource, 
    normalizeSources, 
    buildMarkdownDocument 
};