'use client';

import React, { useState, useEffect, useRef } from 'react';
import Papa from 'papaparse';
import { 
  Upload, 
  FileText, 
  CheckCircle, 
  AlertCircle, 
  Play, 
  Download, 
  Moon, 
  Sun, 
  RefreshCw, 
  Check, 
  X,
  ChevronLeft,
  ChevronRight,
  Eye
} from 'lucide-react';
import styles from './page.module.css';

interface CRMLead {
  created_at: string;
  name: string | null;
  email: string | null;
  country_code: string | null;
  mobile_without_country_code: string | null;
  company: string | null;
  city: string | null;
  state: string | null;
  country: string | null;
  lead_owner: string | null;
  crm_status: string;
  crm_note: string | null;
  data_source: string | null;
  possession_time: string | null;
  description: string | null;
}

interface SkippedLead {
  original: Record<string, any>;
  reason: string;
}

export default function CSVImporterApp() {
  // Theme State
  const [theme, setTheme] = useState<'light' | 'dark'>('dark');

  // CSV States
  const [file, setFile] = useState<File | null>(null);
  const [headers, setHeaders] = useState<string[]>([]);
  const [rawRecords, setRawRecords] = useState<Record<string, any>[]>([]);
  const [previewPage, setPreviewPage] = useState(1);
  const rowsPerPage = 10;

  // Flow State
  // 'upload' -> 'preview' -> 'importing' -> 'results'
  const [step, setStep] = useState<'upload' | 'preview' | 'importing' | 'results'>('upload');
  
  // Drag Over State
  const [isDragActive, setIsDragActive] = useState(false);

  // Import Progress States
  const [progress, setProgress] = useState(0); // 0 to 100
  const [currentBatchInfo, setCurrentBatchInfo] = useState('');
  const [importResults, setImportResults] = useState<{
    imported: CRMLead[];
    skipped: SkippedLead[];
    totalProcessed: number;
  }>({
    imported: [],
    skipped: [],
    totalProcessed: 0
  });

  // UI States
  const [resultTab, setResultTab] = useState<'success' | 'skipped'>('success');
  const [selectedNote, setSelectedNote] = useState<string | null>(null); // For note modal
  const fileInputRef = useRef<HTMLInputElement>(null);

  // Load and apply theme
  useEffect(() => {
    const savedTheme = localStorage.getItem('groweasy-theme') as 'light' | 'dark' | null;
    const initialTheme = savedTheme || 'dark';
    setTheme(initialTheme);
    document.documentElement.setAttribute('data-theme', initialTheme);
  }, []);

  const toggleTheme = () => {
    const nextTheme = theme === 'light' ? 'dark' : 'light';
    setTheme(nextTheme);
    localStorage.setItem('groweasy-theme', nextTheme);
    document.documentElement.setAttribute('data-theme', nextTheme);
  };

  // CSV parsing helper
  const parseCSV = (selectedFile: File) => {
    Papa.parse(selectedFile, {
      header: true,
      skipEmptyLines: 'greedy',
      complete: (results) => {
        if (results.data && results.data.length > 0) {
          const firstRow = results.data[0] as Record<string, any>;
          setHeaders(Object.keys(firstRow));
          setRawRecords(results.data as Record<string, any>[]);
          setFile(selectedFile);
          setPreviewPage(1);
          setStep('preview');
        } else {
          alert('CSV file is empty or invalid.');
        }
      },
      error: (err) => {
        alert(`Error parsing CSV: ${err.message}`);
      }
    });
  };

  // Drag-and-drop Handlers
  const handleDrag = (e: React.DragEvent) => {
    e.preventDefault();
    e.stopPropagation();
    if (e.type === "dragenter" || e.type === "dragover") {
      setIsDragActive(true);
    } else if (e.type === "dragleave") {
      setIsDragActive(false);
    }
  };

  const handleDrop = (e: React.DragEvent) => {
    e.preventDefault();
    e.stopPropagation();
    setIsDragActive(false);

    if (e.dataTransfer.files && e.dataTransfer.files[0]) {
      const droppedFile = e.dataTransfer.files[0];
      if (droppedFile.name.endsWith('.csv') || droppedFile.type === 'text/csv') {
        parseCSV(droppedFile);
      } else {
        alert('Please upload a valid CSV file.');
      }
    }
  };

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    if (e.target.files && e.target.files[0]) {
      parseCSV(e.target.files[0]);
    }
  };

  const triggerFileSelect = () => {
    fileInputRef.current?.click();
  };

  // Start Batch AI Processing
  const startImport = async () => {
    setStep('importing');
    setProgress(0);
    setCurrentBatchInfo('Initializing AI models...');

    const batchSize = 15;
    const totalRecords = rawRecords.length;
    const totalBatches = Math.ceil(totalRecords / batchSize);
    
    const importedLeads: CRMLead[] = [];
    const skippedLeads: SkippedLead[] = [];

    const apiUrl = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:5000';

    for (let i = 0; i < totalRecords; i += batchSize) {
      const batch = rawRecords.slice(i, i + batchSize);
      const batchNum = Math.floor(i / batchSize) + 1;
      
      setCurrentBatchInfo(`Processing batch ${batchNum} of ${totalBatches}...`);

      let success = false;
      let attempts = 3;
      let batchRes: any = null;

      // Retry mechanism for each batch
      while (attempts > 0 && !success) {
        try {
          const response = await fetch(`${apiUrl}/api/import`, {
            method: 'POST',
            headers: {
              'Content-Type': 'application/json'
            },
            body: JSON.stringify({ records: batch })
          });

          if (!response.ok) {
            throw new Error(`Server returned status ${response.status}`);
          }

          batchRes = await response.json();
          if (batchRes.success) {
            success = true;
          } else {
            throw new Error(batchRes.error || 'Batch import failed');
          }
        } catch (err: any) {
          attempts--;
          console.warn(`Batch ${batchNum} attempt failed. Attempts remaining: ${attempts}. Error: ${err.message}`);
          if (attempts > 0) {
            setCurrentBatchInfo(`Batch ${batchNum} failed. Retrying... (${attempts} attempts left)`);
            await new Promise(resolve => setTimeout(resolve, 1500));
          } else {
            // Out of retries, mark all in this batch as failed
            console.error(`Batch ${batchNum} failed completely after 3 attempts.`);
            const failedBatchLeads = batch.map(row => ({
              original: row,
              reason: `Batch Processing Error: ${err.message || 'Server connection failed'}`
            }));
            skippedLeads.push(...failedBatchLeads);
          }
        }
      }

      if (success && batchRes) {
        importedLeads.push(...batchRes.imported);
        skippedLeads.push(...batchRes.skipped);
      }

      // Update progress bar
      const progressPercent = Math.min(Math.round(((i + batch.length) / totalRecords) * 100), 100);
      setProgress(progressPercent);
    }

    setImportResults({
      imported: importedLeads,
      skipped: skippedLeads,
      totalProcessed: totalRecords
    });
    setResultTab(importedLeads.length > 0 ? 'success' : 'skipped');
    setStep('results');
  };

  // Download utilities
  const downloadJSON = () => {
    const dataStr = "data:text/json;charset=utf-8," + encodeURIComponent(JSON.stringify(importResults.imported, null, 2));
    const downloadAnchor = document.createElement('a');
    downloadAnchor.setAttribute("href", dataStr);
    downloadAnchor.setAttribute("download", `groweasy_imported_leads_${new Date().getTime()}.json`);
    document.body.appendChild(downloadAnchor);
    downloadAnchor.click();
    downloadAnchor.remove();
  };

  const downloadCSV = () => {
    if (importResults.imported.length === 0) return;
    const csvContent = Papa.unparse(importResults.imported);
    const dataStr = "data:text/csv;charset=utf-8," + encodeURIComponent(csvContent);
    const downloadAnchor = document.createElement('a');
    downloadAnchor.setAttribute("href", dataStr);
    downloadAnchor.setAttribute("download", `groweasy_imported_leads_${new Date().getTime()}.csv`);
    document.body.appendChild(downloadAnchor);
    downloadAnchor.click();
    downloadAnchor.remove();
  };

  // Reset App state
  const resetImporter = () => {
    setFile(null);
    setHeaders([]);
    setRawRecords([]);
    setImportResults({ imported: [], skipped: [], totalProcessed: 0 });
    setProgress(0);
    setCurrentBatchInfo('');
    setStep('upload');
  };

  // Preview Pagination
  const totalPreviewPages = Math.ceil(rawRecords.length / rowsPerPage);
  const currentPreviewRows = rawRecords.slice(
    (previewPage - 1) * rowsPerPage,
    previewPage * rowsPerPage
  );

  return (
    <div className="container" style={{ flex: 1, display: 'flex', flexDirection: 'column' }}>
      {/* Header */}
      <header className={styles.header}>
        <div className={styles.titleArea}>
          <h1>GrowEasy</h1>
          <p>AI-Powered CSV CRM Lead Importer</p>
        </div>
        <div className={styles.actionsArea}>
          <button 
            id="theme-toggle-btn"
            className={styles.themeToggle} 
            onClick={toggleTheme} 
            title="Toggle Light/Dark Theme"
          >
            {theme === 'dark' ? <Sun size={20} /> : <Moon size={20} />}
          </button>
        </div>
      </header>

      {/* Main Dashboard */}
      <main className={styles.main}>
        
        {/* Step 1: Upload Panel */}
        {step === 'upload' && (
          <section className={styles.card} id="upload-panel">
            <h2 className={styles.cardTitle}>
              <Upload size={22} className={styles.dropzoneIcon} />
              Step 1: Upload Leads CSV
            </h2>
            <div 
              id="csv-dropzone"
              className={`${styles.dropzone} ${isDragActive ? styles.dropzoneActive : ''}`}
              onDragEnter={handleDrag}
              onDragLeave={handleDrag}
              onDragOver={handleDrag}
              onDrop={handleDrop}
              onClick={triggerFileSelect}
            >
              <input 
                type="file" 
                ref={fileInputRef} 
                className="hidden" 
                style={{ display: 'none' }}
                accept=".csv"
                onChange={handleFileChange}
                id="file-input"
              />
              <Upload size={48} className={styles.dropzoneIcon} />
              <div className={styles.dropzoneText}>
                <h3>Drag & drop your CSV file here</h3>
                <p>or click to browse from your computer</p>
                <span>Supports any CSV layout & column headers</span>
              </div>
            </div>
          </section>
        )}

        {/* Step 2: Preview Panel */}
        {step === 'preview' && (
          <section className={styles.card} id="preview-panel">
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
              <h2 className={styles.cardTitle}>
                <FileText size={22} style={{ color: 'hsl(var(--primary))' }} />
                Step 2: Preview Uploaded Data
              </h2>
              <div style={{ display: 'flex', gap: '0.75rem' }}>
                <button id="cancel-upload-btn" className="btn btn-secondary" onClick={resetImporter}>
                  Upload Different File
                </button>
                <button id="confirm-import-btn" className="btn btn-primary" onClick={startImport}>
                  <Play size={16} /> Confirm & Import with AI
                </button>
              </div>
            </div>

            <div style={{ fontSize: '0.9rem', color: 'hsl(var(--muted-foreground))' }}>
              File: <strong>{file?.name}</strong> | Total records: <strong>{rawRecords.length}</strong>
            </div>

            {/* Scrollable Sticky Header Table */}
            <div className={styles.tableContainer}>
              <table className={styles.table} id="preview-table">
                <thead>
                  <tr>
                    {headers.map((h, i) => (
                      <th key={i}>{h}</th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {currentPreviewRows.map((row, rowIndex) => (
                    <tr key={rowIndex}>
                      {headers.map((h, colIndex) => (
                        <td key={colIndex}>{String(row[h] ?? '')}</td>
                      ))}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            {/* Pagination controls */}
            {totalPreviewPages > 1 && (
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginTop: '0.5rem' }}>
                <span style={{ fontSize: '0.85rem', color: 'hsl(var(--muted-foreground))' }}>
                  Showing page {previewPage} of {totalPreviewPages}
                </span>
                <div style={{ display: 'flex', gap: '0.5rem' }}>
                  <button 
                    className="btn btn-outline" 
                    style={{ padding: '0.4rem 0.8rem' }}
                    onClick={() => setPreviewPage(p => Math.max(p - 1, 1))}
                    disabled={previewPage === 1}
                    id="prev-page-btn"
                  >
                    <ChevronLeft size={16} />
                  </button>
                  <button 
                    className="btn btn-outline" 
                    style={{ padding: '0.4rem 0.8rem' }}
                    onClick={() => setPreviewPage(p => Math.min(p + 1, totalPreviewPages))}
                    disabled={previewPage === totalPreviewPages}
                    id="next-page-btn"
                  >
                    <ChevronRight size={16} />
                  </button>
                </div>
              </div>
            )}
          </section>
        )}

        {/* Step 3: Importing / Progress State */}
        {step === 'importing' && (
          <section className={styles.card} id="importing-panel">
            <h2 className={styles.cardTitle}>
              <RefreshCw size={22} className="animate-spin" style={{ color: 'hsl(var(--primary))' }} />
              Step 3: Extracting CRM fields via AI...
            </h2>
            <div className={styles.progressWrapper}>
              <div className={styles.progressInfo}>
                <span>{currentBatchInfo}</span>
                <span>{progress}%</span>
              </div>
              <div className={styles.progressBarContainer}>
                <div className={styles.progressBar} style={{ width: `${progress}%` }}></div>
              </div>
              <p style={{ fontSize: '0.85rem', color: 'hsl(var(--muted-foreground))', marginTop: '0.5rem', textAlign: 'center' }}>
                Our Gemini AI is mapping columns and parsing records in batches. Please do not close this window.
              </p>
            </div>
          </section>
        )}

        {/* Step 4: Results Display */}
        {step === 'results' && (
          <section className={styles.card} id="results-panel">
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
              <h2 className={styles.cardTitle}>
                <CheckCircle size={22} style={{ color: 'hsl(var(--status-good))' }} />
                Step 4: AI CRM Extraction Completed!
              </h2>
              <button id="import-new-btn" className="btn btn-secondary" onClick={resetImporter}>
                Import New CSV
              </button>
            </div>

            {/* Stats Metrics Banner */}
            <div className={styles.statsGrid}>
              <div className={styles.statCard}>
                <span className={styles.statLabel}>Total Processed</span>
                <span className={styles.statValue} style={{ color: 'hsl(var(--foreground))' }}>
                  {importResults.totalProcessed}
                </span>
              </div>
              <div className={styles.statCard}>
                <span className={styles.statLabel}>Successfully Mapped</span>
                <span className={styles.statValue} style={{ color: 'hsl(var(--status-good))' }}>
                  {importResults.imported.length}
                </span>
              </div>
              <div className={styles.statCard}>
                <span className={styles.statLabel}>Skipped Records</span>
                <span className={styles.statValue} style={{ color: importResults.skipped.length > 0 ? 'hsl(var(--status-bad))' : 'hsl(var(--muted-foreground))' }}>
                  {importResults.skipped.length}
                </span>
              </div>
              <div className={styles.statCard}>
                <span className={styles.statLabel}>Success Rate</span>
                <span className={styles.statValue} style={{ color: 'hsl(var(--primary))' }}>
                  {importResults.totalProcessed > 0 
                    ? ((importResults.imported.length / importResults.totalProcessed) * 100).toFixed(0) + '%' 
                    : '0%'
                  }
                </span>
              </div>
            </div>

            {/* Tab Selector & Downloader */}
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '1rem' }}>
              <div className={styles.tabsList}>
                <button 
                  id="tab-success-btn"
                  className={`${styles.tabTrigger} ${resultTab === 'success' ? styles.tabTriggerActive : ''}`}
                  onClick={() => setResultTab('success')}
                >
                  <Check size={16} /> Mapped Leads
                  <span className={styles.tabTriggerCount}>{importResults.imported.length}</span>
                </button>
                <button 
                  id="tab-skipped-btn"
                  className={`${styles.tabTrigger} ${resultTab === 'skipped' ? styles.tabTriggerActive : ''}`}
                  onClick={() => setResultTab('skipped')}
                >
                  <X size={16} /> Skipped Rows
                  <span className={styles.tabTriggerCount}>{importResults.skipped.length}</span>
                </button>
              </div>

              {/* Exports */}
              {resultTab === 'success' && importResults.imported.length > 0 && (
                <div style={{ display: 'flex', gap: '0.5rem' }}>
                  <button id="download-json-btn" className="btn btn-outline" style={{ padding: '0.5rem 0.8rem' }} onClick={downloadJSON} title="Download as JSON">
                    <Download size={16} /> JSON
                  </button>
                  <button id="download-csv-btn" className="btn btn-primary" style={{ padding: '0.5rem 0.8rem' }} onClick={downloadCSV} title="Download as CSV">
                    <Download size={16} /> Export CSV
                  </button>
                </div>
              )}
            </div>

            {/* Results Table View */}
            {resultTab === 'success' ? (
              importResults.imported.length === 0 ? (
                <div style={{ textAlign: 'center', padding: '3rem', color: 'hsl(var(--muted-foreground))' }}>
                  No leads successfully mapped.
                </div>
              ) : (
                <div className={styles.tableContainer}>
                  <table className={styles.table} id="results-success-table">
                    <thead>
                      <tr>
                        <th>Date</th>
                        <th>Name</th>
                        <th>Email</th>
                        <th>Phone</th>
                        <th>Company</th>
                        <th>Location</th>
                        <th>Source</th>
                        <th>Status</th>
                        <th>Notes</th>
                      </tr>
                    </thead>
                    <tbody>
                      {importResults.imported.map((lead, idx) => (
                        <tr key={idx}>
                          <td>{lead.created_at ? lead.created_at.split('T')[0] : ''}</td>
                          <td><strong>{lead.name || '-'}</strong></td>
                          <td>{lead.email || '-'}</td>
                          <td>
                            {lead.country_code ? `${lead.country_code} ` : ''}
                            {lead.mobile_without_country_code || '-'}
                          </td>
                          <td>{lead.company || '-'}</td>
                          <td>
                            {[lead.city, lead.state, lead.country].filter(Boolean).join(', ') || '-'}
                          </td>
                          <td>
                            {lead.data_source ? (
                              <span className="badge badge-neutral" style={{ fontSize: '0.7rem' }}>
                                {lead.data_source}
                              </span>
                            ) : '-'}
                          </td>
                          <td>
                            <span className={`badge ${
                              lead.crm_status === 'SALE_DONE' ? 'badge-good' :
                              lead.crm_status === 'GOOD_LEAD_FOLLOW_UP' ? 'badge-pending' :
                              lead.crm_status === 'DID_NOT_CONNECT' ? 'badge-neutral' : 'badge-bad'
                            }`}>
                              {lead.crm_status.replace(/_/g, ' ')}
                            </span>
                          </td>
                          <td 
                            className={lead.crm_note ? styles.notesCell : ''}
                            onClick={() => lead.crm_note && setSelectedNote(lead.crm_note)}
                            title={lead.crm_note || ''}
                          >
                            {lead.crm_note ? (
                              <span style={{ display: 'flex', alignItems: 'center', gap: '0.25rem' }}>
                                <Eye size={12} /> View Note
                              </span>
                            ) : '-'}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )
            ) : (
              importResults.skipped.length === 0 ? (
                <div style={{ textAlign: 'center', padding: '3rem', color: 'hsl(var(--muted-foreground))' }}>
                  No records skipped. All rows mapped successfully!
                </div>
              ) : (
                <div className={styles.tableContainer}>
                  <table className={styles.table} id="results-skipped-table">
                    <thead>
                      <tr>
                        <th style={{ width: '30%' }}>Reason for Skip</th>
                        <th>Original Raw Row Content</th>
                      </tr>
                    </thead>
                    <tbody>
                      {importResults.skipped.map((skipped, idx) => (
                        <tr key={idx}>
                          <td style={{ color: 'hsl(var(--status-bad))', fontWeight: 600, verticalAlign: 'top', whiteSpace: 'normal' }}>
                            <div style={{ display: 'flex', alignItems: 'center', gap: '0.25rem' }}>
                              <AlertCircle size={14} /> {skipped.reason}
                            </div>
                          </td>
                          <td style={{ verticalAlign: 'top', whiteSpace: 'normal', fontFamily: 'monospace', fontSize: '0.75rem' }}>
                            <div style={{ padding: '0.25rem', background: 'hsl(var(--secondary) / 0.3)', borderRadius: '4px' }}>
                              {JSON.stringify(skipped.original)}
                            </div>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )
            )}
          </section>
        )}

      </main>

      {/* Detail Modal for CRM Notes */}
      {selectedNote !== null && (
        <div 
          id="note-modal-overlay"
          style={{
            position: 'fixed',
            top: 0,
            left: 0,
            width: '100%',
            height: '100%',
            backgroundColor: 'rgba(0, 0, 0, 0.65)',
            backdropFilter: 'blur(4px)',
            zIndex: 999,
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center'
          }}
          onClick={() => setSelectedNote(null)}
        >
          <div 
            id="note-modal-content"
            className={styles.card} 
            style={{ 
              maxWidth: '500px', 
              width: '90%', 
              maxHeight: '80%', 
              overflowY: 'auto',
              padding: '2rem',
              gap: '1rem',
              animation: 'scaleUp 0.2s ease-out'
            }}
            onClick={(e) => e.stopPropagation()}
          >
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', borderBottom: '1px solid hsl(var(--border))', paddingBottom: '0.5rem' }}>
              <h3 style={{ fontSize: '1.2rem', fontWeight: 700 }}>CRM Lead Notes</h3>
              <button 
                id="close-modal-btn"
                className="btn btn-outline" 
                style={{ padding: '0.25rem', minHeight: 'unset', width: '28px', height: '28px', borderRadius: '50%' }} 
                onClick={() => setSelectedNote(null)}
              >
                <X size={14} />
              </button>
            </div>
            <div style={{ whiteSpace: 'pre-wrap', fontSize: '0.92rem', color: 'hsl(var(--foreground))', lineHeight: '1.6' }}>
              {selectedNote}
            </div>
          </div>
        </div>
      )}

      {/* Footer */}
      <footer style={{ marginTop: 'auto', padding: '1.5rem 0', textAlign: 'center', fontSize: '0.8rem', color: 'hsl(var(--muted-foreground))', borderTop: '1px solid hsl(var(--border))' }}>
        GrowEasy CSV Importer Assignment &copy; {new Date().getFullYear()}. All rights reserved.
      </footer>
    </div>
  );
}
