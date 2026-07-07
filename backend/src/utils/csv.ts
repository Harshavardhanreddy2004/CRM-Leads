import { Readable } from 'stream';
import csvParser from 'csv-parser';

/**
 * Parses a CSV buffer into an array of key-value objects representing rows.
 */
export function parseCSVBuffer(buffer: Buffer): Promise<Record<string, string>[]> {
  return new Promise((resolve, reject) => {
    const results: Record<string, string>[] = [];
    const text = buffer.toString('utf-8');
    
    const stream = Readable.from(text);
    stream
      .pipe(csvParser({
        mapHeaders: ({ header }) => header.trim()
      }))
      .on('data', (data) => {
        // Trim all values
        const trimmedData: Record<string, string> = {};
        for (const key in data) {
          trimmedData[key] = (data[key] || '').trim();
        }
        results.push(trimmedData);
      })
      .on('end', () => resolve(results))
      .on('error', (err) => reject(err));
  });
}
