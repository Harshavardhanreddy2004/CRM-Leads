import { Request, Response } from 'express';
import { parseCSVBuffer } from '../utils/csv.js';
import { processBatchWithAI, ProcessedRecord } from '../services/ai.js';

const BATCH_SIZE = 15;

/**
 * Endpoint to parse uploaded CSV and return preview rows and headers
 */
export async function uploadPreview(req: Request, res: Response): Promise<void> {
  try {
    if (!req.file) {
      res.status(400).json({ error: 'No file uploaded. Please upload a valid CSV file.' });
      return;
    }

    const records = await parseCSVBuffer(req.file.buffer);
    if (records.length === 0) {
      res.status(400).json({ error: 'CSV file is empty.' });
      return;
    }

    // Get unique headers present in the file
    const headers = Object.keys(records[0]);

    res.status(200).json({
      success: true,
      headers,
      totalRows: records.length,
      previewRows: records // Return all rows so the frontend can display them and virtualize/scroll them
    });
  } catch (error: any) {
    console.error('Preview error:', error);
    res.status(500).json({ error: `Failed to parse CSV file: ${error.message || 'Unknown error'}` });
  }
}

/**
 * Endpoint to confirm import and run AI mapping on the records
 */
export async function confirmImport(req: Request, res: Response): Promise<void> {
  try {
    const { records } = req.body;

    if (!records || !Array.isArray(records)) {
      res.status(400).json({ error: 'Invalid payload. "records" must be an array of objects.' });
      return;
    }

    if (records.length === 0) {
      res.status(400).json({ error: 'No records to import.' });
      return;
    }

    const totalRecords = records.length;
    const allResults: ProcessedRecord[] = [];
    
    // Calculate total batches
    const totalBatches = Math.ceil(totalRecords / BATCH_SIZE);
    
    console.log(`Starting AI import of ${totalRecords} records in ${totalBatches} batches...`);

    // Process batches sequentially to prevent rate limits or key overloads
    for (let i = 0; i < totalRecords; i += BATCH_SIZE) {
      const batch = records.slice(i, i + BATCH_SIZE);
      const batchIndex = Math.floor(i / BATCH_SIZE);
      
      console.log(`Processing batch ${batchIndex + 1}/${totalBatches}...`);
      
      const batchResults = await processBatchWithAI(batch, batchIndex);
      allResults.push(...batchResults);
    }

    // Aggregate statistics
    const importedLeads = allResults.filter(r => r.success).map(r => r.mapped);
    const skippedLeads = allResults.filter(r => !r.success).map(r => ({
      original: r.original,
      reason: r.skipReason || 'Unknown error'
    }));

    const totalImported = importedLeads.length;
    const totalSkipped = skippedLeads.length;

    res.status(200).json({
      success: true,
      summary: {
        totalProcessed: totalRecords,
        totalImported,
        totalSkipped,
        successRate: totalRecords > 0 ? ((totalImported / totalRecords) * 100).toFixed(1) + '%' : '0%'
      },
      imported: importedLeads,
      skipped: skippedLeads
    });
  } catch (error: any) {
    console.error('Import error:', error);
    res.status(500).json({ error: `Failed to process import: ${error.message || 'Unknown error'}` });
  }
}
