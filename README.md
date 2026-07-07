# GrowEasy AI-Powered CSV Importer

An intelligent CSV lead importer that accepts CSV files of any schema, parses them, displays previews, and accurately maps them into GrowEasy's CRM format using Gemini AI.

## Project Demo Features

*   **Intelligent AI Mapping**: Dynamically analyzes the column headings and values using **Gemini 2.5 Flash** (via `@google/genai` SDK) to resolve diverse labels (e.g. `e-mail` / `User Email` -> `email`, `Conversion Time` -> `created_at`, `full_name` -> `name`).
*   **Drag & Drop Upload**: Upload files via dragging onto the dropzone or selecting from the file picker.
*   **Sticky-Header Responsive Preview Table**: View a client-side parsed preview table (using PapaParse) before processing, supporting vertical and horizontal scrolling and table pagination for handling massive datasets smoothly.
*   **Incremental Processing & Real-time Progress Bar**: Batches records in chunks of 15 and processes them sequentially, updating a real-time progress bar.
*   **Automatic Retries**: Implements a frontend retry mechanism that auto-retries failed batches up to 3 times with exponential backoff on the backend, safeguarding against intermittent connection glitches.
*   **Success & Skipped Summary**: View total processed, successfully mapped, and skipped records (including a detailed reason card for each skipped record, e.g. lack of email/phone).
*   **Note Modal Viewer**: Clicking long crm_notes maps to a modal, keeping the main results table clean.
*   **JSON & CSV Export**: Export the final mapped leads in CSV or JSON format with a single click.
*   **Vibrant Dark/Light Design**: Premium HSL-based dark mode design with elegant glassmorphism.
*   **Docker Containerization**: Includes Dockerfiles and a `docker-compose` manifest.

---

## Directory Structure

```text
groweasy-csv-importer/
├── docker-compose.yml          # Docker Compose configuration
├── mock-data/                  # Mock CSV samples
│   ├── facebook_leads.csv      # Typical Facebook Leads export
│   ├── google_ads.csv          # Typical Google Ads lead export
│   └── messy_data.csv          # Messy fields & records for AI edge-case checks
├── backend/                    # Node.js + Express API
│   ├── src/
│   │   ├── controllers/        # Express request handling
│   │   ├── services/           # Gemini AI mapping service & Vitest unit tests
│   │   ├── utils/              # Stream-based CSV parser
│   │   └── server.ts           # Server setup & routes
│   ├── Dockerfile
│   ├── package.json
│   └── tsconfig.json
└── frontend/                   # Next.js App Router (TypeScript)
    ├── src/
    │   └── app/                # Pages, global CSS, layout
    ├── Dockerfile
    ├── package.json
    └── next.config.js
```

---

## Tech Stack

*   **Frontend**: Next.js 14, React 18, PapaParse, Lucide Icons, CSS Modules.
*   **Backend**: Node.js, Express, TypeScript, Multer, csv-parser, Zod.
*   **AI Engine**: Gemini 2.5 Flash (`@google/genai` client).

---

## Local Setup Instructions

### Prerequisites
*   Node.js (v18 or higher)
*   npm

### 1. Configure Environment Variables
Inside the `backend/` directory, create a `.env` file and append your Gemini API Key:
```env
PORT=5000
GEMINI_API_KEY=your_gemini_api_key_here
```

### 2. Start the Backend Server
```bash
cd backend
npm install
npm run dev
```
The backend server will run at `http://localhost:5000`. You can check the health status at `http://localhost:5000/api/health`.

### 3. Run Backend Unit Tests
To run schema validation tests:
```bash
cd backend
npm run test
```

### 4. Start the Frontend Server
Open a new terminal session:
```bash
cd frontend
npm install
npm run dev
```
The frontend will run at `http://localhost:3000`. Open it in your browser.

---

## Docker Compose Setup

Run the entire application in Docker (automatically spins up both servers):
```bash
docker-compose up --build
```
Ensure you have set `GEMINI_API_KEY` in your root environment or the `backend/.env` file.
*   Frontend: `http://localhost:3000`
*   Backend: `http://localhost:5000`

---

## CRM Format Constraints & Mapping Rules

Our backend AI engine strictly maps columns to the GrowEasy Lead format:
1.  **Lead Status**: Must be one of `GOOD_LEAD_FOLLOW_UP`, `DID_NOT_CONNECT`, `BAD_LEAD`, or `SALE_DONE`.
2.  **Data Source**: Validates values like `leads_on_demand`, `meridian_tower`, `eden_park`, `varah_swamy`, `sarjapur_plots`, or leaves it blank.
3.  **Invalid Records Filter**: If a lead contains *neither* an email *nor* a mobile number, the engine automatically tags it as **skipped** with a reason, showing it in the "Skipped Rows" tab.
4.  **Date Normalization**: `created_at` timestamp is formatted so it compiles correctly with `new Date(created_at)`.
5.  **Multi-contact Consolidation**: If multiple emails or phone numbers are found in a single row, the first is set as the primary field, and the remainder are formatted into the `crm_note` field.
