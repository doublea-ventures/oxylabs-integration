#!/usr/bin/env node

const fs = require('fs');
const path = require('path');
const { execSync } = require('child_process');

/**
 * Batch Processing Wrapper for Oxylabs Responses
 * Processes all raw JSON responses and generates organized markdown output
 * Usage: node process_all_responses.js [OPTIONS]
 */

// ============================================================================
// CONFIGURATION & GLOBALS
// ============================================================================

const DEFAULT_INPUT_DIR = 'batch_output_20250808';
const PROMPT_FILE_PATTERN = /^prompt_\d+_response\.json$/;

let globalStats = {
    totalFiles: 0,
    processed: 0,
    skipped: 0,
    failed: 0,
    sources: {}
};

// ============================================================================
// CLI INTERFACE
// ============================================================================

/**
 * Display help information
 */
function showHelp() {
    console.log(`Usage: node process_all_responses.js [OPTIONS]

Description:
  Batch process all raw Oxylabs response files and generate markdown output.
  Automatically discovers source directories and processes prompt_*_response.json files.

Options:
  --input-dir DIR     Base directory containing source folders (default: ${DEFAULT_INPUT_DIR})
  --overwrite         Overwrite existing markdown files (default: skip existing)
  --verbose, -v       Show detailed processing information
  --dry-run          Show what would be processed without creating files
  --source SOURCE    Process only specific source (chatgpt|google|perplexity)
  --help, -h         Show this help message

Examples:
  node process_all_responses.js                           # Process all sources
  node process_all_responses.js --source chatgpt          # Process only ChatGPT
  node process_all_responses.js --verbose                 # Show detailed output
  node process_all_responses.js --dry-run                 # Preview without processing
  node process_all_responses.js --overwrite               # Overwrite existing files
  node process_all_responses.js --input-dir my_batch      # Use different input directory

Output Structure:
  input_dir/
  ├── chatgpt/
  │   ├── raw/                    (existing JSON files)
  │   └── md/                     (generated markdown files)
  ├── google-ai-overviews/
  │   ├── raw/                    (existing JSON files)
  │   └── md/                     (generated markdown files)
  └── perplexity/
      ├── raw/                    (existing JSON files)
      └── md/                     (generated markdown files)`);
}

/**
 * Parse command line arguments
 */
function parseArguments() {
    const args = process.argv.slice(2);
    const options = {
        inputDir: DEFAULT_INPUT_DIR,
        overwrite: false,
        verbose: false,
        dryRun: false,
        source: null
    };

    for (let i = 0; i < args.length; i++) {
        const arg = args[i];
        
        if (arg === '--help' || arg === '-h') {
            showHelp();
            process.exit(0);
        } else if (arg === '--input-dir') {
            if (i + 1 >= args.length) {
                console.error('Error: --input-dir requires a directory path');
                process.exit(1);
            }
            options.inputDir = args[i + 1];
            i++; // Skip the next argument
        } else if (arg === '--source') {
            if (i + 1 >= args.length) {
                console.error('Error: --source requires a value (chatgpt|google|perplexity)');
                process.exit(1);
            }
            const sourceValue = args[i + 1];
            if (!['chatgpt', 'google', 'perplexity'].includes(sourceValue)) {
                console.error('Error: --source must be one of: chatgpt, google, perplexity');
                process.exit(1);
            }
            options.source = sourceValue;
            i++; // Skip the next argument
        } else if (arg === '--overwrite') {
            options.overwrite = true;
        } else if (arg === '--verbose' || arg === '-v') {
            options.verbose = true;
        } else if (arg === '--dry-run') {
            options.dryRun = true;
        } else {
            console.error(`Error: Unknown argument '${arg}'`);
            console.error('Use --help for usage information');
            process.exit(1);
        }
    }

    return options;
}

// ============================================================================
// SOURCE DISCOVERY & DIRECTORY MANAGEMENT
// ============================================================================

/**
 * Discover all source directories with raw folders
 */
function discoverSources(inputDir, targetSource = null) {
    if (!fs.existsSync(inputDir)) {
        throw new Error(`Input directory '${inputDir}' not found`);
    }

    const sources = [];
    const entries = fs.readdirSync(inputDir, { withFileTypes: true });
    
    for (const entry of entries) {
        if (entry.isDirectory() && !entry.name.startsWith('.')) {
            const sourcePath = path.join(inputDir, entry.name);
            const rawPath = path.join(sourcePath, 'raw');
            
            if (fs.existsSync(rawPath)) {
                // If targetSource is specified, only include that source
                if (targetSource && entry.name !== targetSource) {
                    continue;
                }
                
                sources.push({
                    name: entry.name,
                    path: sourcePath,
                    rawPath: rawPath,
                    mdPath: path.join(sourcePath, 'md')
                });
            }
        }
    }

    if (sources.length === 0) {
        if (targetSource) {
            throw new Error(`No source directory found for '${targetSource}' in '${inputDir}'`);
        } else {
            throw new Error(`No source directories with 'raw' folders found in '${inputDir}'`);
        }
    }

    return sources;
}

/**
 * Create markdown directories if they don't exist
 */
function createDirectories(sources, dryRun = false) {
    for (const source of sources) {
        if (!fs.existsSync(source.mdPath)) {
            if (dryRun) {
                console.log(`[DRY-RUN] Would create directory: ${source.mdPath}`);
            } else {
                fs.mkdirSync(source.mdPath, { recursive: true });
                console.log(`Created directory: ${source.mdPath}`);
            }
        }
    }
}

/**
 * Get all prompt response files from a raw directory
 */
function getPromptFiles(rawPath) {
    try {
        const files = fs.readdirSync(rawPath);
        return files.filter(file => PROMPT_FILE_PATTERN.test(file));
    } catch (error) {
        throw new Error(`Failed to read directory '${rawPath}': ${error.message}`);
    }
}

// ============================================================================
// FILE PROCESSING
// ============================================================================

/**
 * Process a single JSON file to markdown
 */
function processFile(inputPath, outputPath, sourceName, verbose = false, dryRun = false) {
    try {
        if (verbose) {
            console.log(`  Processing: ${path.basename(inputPath)}`);
        }

        if (dryRun) {
            console.log(`[DRY-RUN] Would process: ${inputPath} -> ${outputPath}`);
            return { success: true, skipped: false };
        }

        // Map source directory names to processor source types
        const sourceMap = {
            'chatgpt': 'chatgpt',
            'google-ai-overviews': 'google',
            'perplexity': 'perplexity'
        };
        
        const processorSource = sourceMap[sourceName] || 'auto';
        
        // Use the universal processor script with explicit source
        const command = `node process_oxylabs_response.js "${inputPath}" --source ${processorSource}`;
        const markdown = execSync(command, { encoding: 'utf8' });
        
        // Write markdown to output file
        fs.writeFileSync(outputPath, markdown);
        
        return { success: true, skipped: false };
    } catch (error) {
        return { 
            success: false, 
            skipped: false, 
            error: error.message 
        };
    }
}

/**
 * Process all files for a single source
 */
function processSourceBatch(source, options) {
    console.log(`\nProcessing source: ${source.name}`);
    console.log(`Raw directory: ${source.rawPath}`);
    console.log(`Output directory: ${source.mdPath}`);

    // Initialize source stats
    globalStats.sources[source.name] = {
        processed: 0,
        skipped: 0,
        failed: 0,
        errors: []
    };

    const promptFiles = getPromptFiles(source.rawPath);
    console.log(`Found ${promptFiles.length} prompt files`);

    if (promptFiles.length === 0) {
        console.log(`No prompt files found in ${source.rawPath}`);
        return;
    }

    for (const file of promptFiles) {
        const inputPath = path.join(source.rawPath, file);
        const outputFile = file.replace('.json', '.md');
        const outputPath = path.join(source.mdPath, outputFile);

        // Check if output file already exists
        if (!options.overwrite && fs.existsSync(outputPath)) {
            if (options.verbose) {
                console.log(`  Skipped: ${file} (already exists)`);
            }
            globalStats.skipped++;
            globalStats.sources[source.name].skipped++;
            continue;
        }

        const result = processFile(inputPath, outputPath, source.name, options.verbose, options.dryRun);
        
        if (result.success) {
            globalStats.processed++;
            globalStats.sources[source.name].processed++;
        } else {
            console.error(`  Failed: ${file} - ${result.error}`);
            globalStats.failed++;
            globalStats.sources[source.name].failed++;
            globalStats.sources[source.name].errors.push({
                file: file,
                error: result.error
            });
        }
        
        globalStats.totalFiles++;
    }
}

// ============================================================================
// REPORTING
// ============================================================================

/**
 * Generate and display processing report
 */
function generateReport(options) {
    console.log('\n' + '='.repeat(60));
    console.log('BATCH PROCESSING REPORT');
    console.log('='.repeat(60));
    
    if (options.dryRun) {
        console.log('Mode: DRY RUN (no files were actually processed)');
    }
    
    console.log(`\nOverall Statistics:`);
    console.log(`  Total files: ${globalStats.totalFiles}`);
    console.log(`  Processed: ${globalStats.processed}`);
    console.log(`  Skipped: ${globalStats.skipped}`);
    console.log(`  Failed: ${globalStats.failed}`);
    
    console.log(`\nBy Source:`);
    for (const [sourceName, stats] of Object.entries(globalStats.sources)) {
        console.log(`  ${sourceName}:`);
        console.log(`    Processed: ${stats.processed}`);
        console.log(`    Skipped: ${stats.skipped}`);
        console.log(`    Failed: ${stats.failed}`);
        
        if (stats.errors.length > 0) {
            console.log(`    Errors:`);
            for (const error of stats.errors) {
                console.log(`      ${error.file}: ${error.error}`);
            }
        }
    }
    
    // Summary
    const successRate = globalStats.totalFiles > 0 
        ? Math.round((globalStats.processed / globalStats.totalFiles) * 100) 
        : 0;
    
    console.log(`\nSuccess Rate: ${successRate}%`);
    
    if (globalStats.failed > 0) {
        console.log(`\nWarning: ${globalStats.failed} files failed to process. Check error messages above.`);
    }
}

// ============================================================================
// MAIN EXECUTION
// ============================================================================

/**
 * Main function
 */
function main() {
    const options = parseArguments();
    
    console.log('Oxylabs Response Batch Processor');
    console.log('================================');
    
    if (options.dryRun) {
        console.log('Running in DRY-RUN mode - no files will be created');
    }
    
    console.log(`Input directory: ${options.inputDir}`);
    if (options.source) {
        console.log(`Target source: ${options.source}`);
    }
    
    try {
        // Discover sources
        const sources = discoverSources(options.inputDir, options.source);
        console.log(`\nDiscovered ${sources.length} source(s):`);
        for (const source of sources) {
            console.log(`  - ${source.name}`);
        }
        
        // Create output directories
        createDirectories(sources, options.dryRun);
        
        // Process each source
        for (const source of sources) {
            processSourceBatch(source, options);
        }
        
        // Generate report
        generateReport(options);
        
    } catch (error) {
        console.error(`Error: ${error.message}`);
        process.exit(1);
    }
}

// Run the script
if (require.main === module) {
    main();
}

module.exports = {
    discoverSources,
    processFile,
    generateReport
};