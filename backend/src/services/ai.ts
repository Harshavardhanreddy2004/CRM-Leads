import { GoogleGenerativeAI } from '@google/generative-ai';
import { z } from 'zod';
import dotenv from 'dotenv';

dotenv.config();

// Initialize the Gemini API client
const apiKey = process.env.GEMINI_API_KEY || '';
const genAI = new GoogleGenerativeAI(apiKey);

// Define Zod schema for validation
export const LeadStatusSchema = z.enum([
  'GOOD_LEAD_FOLLOW_UP',
  'DID_NOT_CONNECT',
  'BAD_LEAD',
  'SALE_DONE'
]);

export const DataSourceSchema = z.enum([
  'leads_on_demand',
  'meridian_tower',
  'eden_park',
  'varah_swamy',
  'sarjapur_plots'
]).or(z.literal('')).nullable();

export const CRMLeadSchema = z.object({
  created_at: z.string(), // Must be convertible using new Date()
  name: z.string().nullable().default(null),
  email: z.string().nullable().default(null),
  country_code: z.string().nullable().default(null),
  mobile_without_country_code: z.string().nullable().default(null),
  company: z.string().nullable().default(null),
  city: z.string().nullable().default(null),
  state: z.string().nullable().default(null),
  country: z.string().nullable().default(null),
  lead_owner: z.string().nullable().default(null),
  crm_status: LeadStatusSchema.default('GOOD_LEAD_FOLLOW_UP'),
  crm_note: z.string().nullable().default(null),
  data_source: DataSourceSchema.default(null),
  possession_time: z.string().nullable().default(null),
  description: z.string().nullable().default(null),
});

export type CRMLead = z.infer<typeof CRMLeadSchema>;

export interface ProcessedRecord {
  success: boolean;
  mapped: CRMLead | null;
  original: Record<string, any>;
  skipReason?: string;
}

const SYSTEM_INSTRUCTION = `
You are an expert CRM Data Mapping Agent. Your task is to map a batch of raw records (from various CSV file schemas) into the GrowEasy CRM format.
For each record in the input list, you must output a mapped JSON object containing the fields specified below.

GrowEasy CRM Format Schema:
1. created_at (string): The date and time when the lead was created. MUST be in a format convertible using Javascript's new Date(created_at) (e.g. 'YYYY-MM-DD HH:mm:ss' or ISO 8601). If not provided, use the current date/time.
2. name (string | null): The lead's full name. If split into first/last name columns, combine them.
3. email (string | null): The primary email. If multiple emails exist, use the first, and put the rest in crm_note.
4. country_code (string | null): The country dialing code (e.g. '+91', '+1').
5. mobile_without_country_code (string | null): The mobile phone number WITHOUT the country code. If the raw number contains the country code, strip it. If multiple numbers exist, use the first, and put the rest in crm_note.
6. company (string | null): Company name.
7. city (string | null): City.
8. state (string | null): State.
9. country (string | null): Country.
10. lead_owner (string | null): Lead owner (usually email or name).
11. crm_status (string): Must be EXACTLY one of:
    - GOOD_LEAD_FOLLOW_UP
    - DID_NOT_CONNECT
    - BAD_LEAD
    - SALE_DONE
    If not specified or clear, default to 'GOOD_LEAD_FOLLOW_UP'.
12. crm_note (string | null): Detailed remarks, follow-up notes, additional phone numbers, additional email addresses, and any other useful raw information from the record that did not map directly into other fields. Use this field to preserve extra metadata.
13. data_source (string | null): Must be EXACTLY one of:
    - leads_on_demand
    - meridian_tower
    - eden_park
    - varah_swamy
    - sarjapur_plots
    Or set to empty string "" if none match confidently.
14. possession_time (string | null): Property possession time or timeframe if mentioned.
15. description (string | null): Additional description.

CRITICAL RULES:
- If a record has NEITHER a valid email address NOR a valid mobile number, you MUST set "success": false and set "skipReason": "Missing email and mobile number".
- Otherwise, map the record, set "success": true, and provide the "mapped" object conforming to the schema.
- Preserve all line breaks inside notes/description by escaping them as '\\n'.
- Do not make up information. Use only details present in the record.

You must return a JSON object with a key 'results' which is an array of objects. Each object in the 'results' array must have the structure:
{
  "index": number (0-based index corresponding to the input array index),
  "success": boolean,
  "mapped": <CRMLead schema or null>,
  "skipReason": string (optional, if success is false)
}
`;

/**
 * Process a batch of raw records using Gemini
 */
export async function processBatchWithAI(
  records: Record<string, any>[],
  batchIndex: number
): Promise<ProcessedRecord[]> {
  if (!apiKey) {
    throw new Error('GEMINI_API_KEY is not defined in environment variables.');
  }

  // Format prompt payload
  const prompt = `
Batch Index: ${batchIndex}
Input Records to Map:
${JSON.stringify(records, null, 2)}
`;

  let attempts = 3;
  let delay = 1000;

  const model = genAI.getGenerativeModel({
    model: 'gemini-1.5-flash',
    systemInstruction: SYSTEM_INSTRUCTION,
  });

  while (attempts > 0) {
    try {
      const response = await model.generateContent({
        contents: [
          {
            role: 'user',
            parts: [{ text: prompt }]
          }
        ],
        generationConfig: {
          responseMimeType: 'application/json',
          responseSchema: {
            type: 'object' as any,
            properties: {
              results: {
                type: 'array' as any,
                items: {
                  type: 'object' as any,
                  properties: {
                    index: { type: 'integer' as any },
                    success: { type: 'boolean' as any },
                    skipReason: { type: 'string' as any },
                    mapped: {
                      type: 'object' as any,
                      properties: {
                        created_at: { type: 'string' as any },
                        name: { type: 'string' as any, nullable: true },
                        email: { type: 'string' as any, nullable: true },
                        country_code: { type: 'string' as any, nullable: true },
                        mobile_without_country_code: { type: 'string' as any, nullable: true },
                        company: { type: 'string' as any, nullable: true },
                        city: { type: 'string' as any, nullable: true },
                        state: { type: 'string' as any, nullable: true },
                        country: { type: 'string' as any, nullable: true },
                        lead_owner: { type: 'string' as any, nullable: true },
                        crm_status: { type: 'string' as any },
                        crm_note: { type: 'string' as any, nullable: true },
                        data_source: { type: 'string' as any, nullable: true },
                        possession_time: { type: 'string' as any, nullable: true },
                        description: { type: 'string' as any, nullable: true }
                      },
                      required: ['created_at', 'crm_status']
                    }
                  },
                  required: ['index', 'success']
                }
              }
            },
            required: ['results']
          } as any
        }
      });

      const responseText = response.response.text() || '{}';
      const parsedResponse = JSON.parse(responseText);

      const resultsMap = new Map<number, any>();
      if (parsedResponse.results && Array.isArray(parsedResponse.results)) {
        for (const item of parsedResponse.results) {
          resultsMap.set(item.index, item);
        }
      }

      // Map back to the ProcessedRecord structure, matching input order
      const processed: ProcessedRecord[] = records.map((record, index) => {
        const result = resultsMap.get(index);
        if (!result) {
          return {
            success: false,
            mapped: null,
            original: record,
            skipReason: 'AI failed to process this record in the batch'
          };
        }

        if (result.success && result.mapped) {
          // Double-check validations with Zod
          try {
            const validated = CRMLeadSchema.parse(result.mapped);
            return {
              success: true,
              mapped: validated,
              original: record
            };
          } catch (zodError: any) {
            return {
              success: false,
              mapped: null,
              original: record,
              skipReason: `Validation error: ${zodError.message}`
            };
          }
        } else {
          return {
            success: false,
            mapped: null,
            original: record,
            skipReason: result.skipReason || 'Skipped by AI mapping logic'
          };
        }
      });

      return processed;
    } catch (error: any) {
      attempts--;
      console.error(`AI batch processing error (attempts remaining: ${attempts}):`, error.message);
      if (attempts === 0) {
        console.warn('AI service failed or key is blocked. Falling back to intelligent local heuristic mapper...');
        return records.map(record => {
          try {
            const mapped = mapRecordHeuristically(record);
            if (mapped) {
              return {
                success: true,
                mapped,
                original: record
              };
            } else {
              return {
                success: false,
                mapped: null,
                original: record,
                skipReason: 'Missing email and mobile number (processed via local heuristic)'
              };
            }
          } catch (err: any) {
            return {
              success: false,
              mapped: null,
              original: record,
              skipReason: `Heuristic mapping error: ${err.message}`
            };
          }
        });
      }
      await new Promise(resolve => setTimeout(resolve, delay));
      delay *= 2; // exponential backoff
    }
  }

  return records.map(record => ({
    success: false,
    mapped: null,
    original: record,
    skipReason: 'Unreachable code reached'
  }));
}

function mapRecordHeuristically(record: Record<string, any>): CRMLead | null {
  const keys = Object.keys(record);
  
  // Helper to find a field by checking case-insensitive match against key names
  const findValue = (possibleNames: string[]): any => {
    for (const key of keys) {
      const normalizedKey = key.toLowerCase().replace(/[\s_-]/g, '');
      for (const name of possibleNames) {
        const normalizedName = name.toLowerCase().replace(/[\s_-]/g, '');
        if (normalizedKey === normalizedName || normalizedKey.includes(normalizedName) || normalizedName.includes(normalizedKey)) {
          return record[key];
        }
      }
    }
    return null;
  };

  // Helper to extract email
  let email = findValue(['email', 'mail', 'emailaddress', 'e-mail']);
  if (!email) {
    // Fallback: search values for something containing @
    for (const key of keys) {
      const val = record[key];
      if (typeof val === 'string' && val.includes('@') && val.includes('.')) {
        email = val;
        break;
      }
    }
  }
  if (email) email = String(email).trim();

  // Helper to extract phone / mobile
  let phoneVal = findValue(['mobile', 'phone', 'contact', 'cell', 'tel', 'phonenumber', 'mobilenumber']);
  let countryCode: string | null = null;
  let mobileWithoutCountryCode: string | null = null;
  
  if (phoneVal) {
    const cleanPhone = String(phoneVal).replace(/[^\d+]/g, '');
    if (cleanPhone.startsWith('+')) {
      if (cleanPhone.startsWith('+91')) {
        countryCode = '+91';
        mobileWithoutCountryCode = cleanPhone.substring(3);
      } else if (cleanPhone.startsWith('+1')) {
        countryCode = '+1';
        mobileWithoutCountryCode = cleanPhone.substring(2);
      } else {
        countryCode = cleanPhone.substring(0, 3);
        mobileWithoutCountryCode = cleanPhone.substring(3);
      }
    } else {
      if (cleanPhone.length === 12 && cleanPhone.startsWith('91')) {
        countryCode = '+91';
        mobileWithoutCountryCode = cleanPhone.substring(2);
      } else if (cleanPhone.length === 10) {
        countryCode = null;
        mobileWithoutCountryCode = cleanPhone;
      } else {
        mobileWithoutCountryCode = cleanPhone;
      }
    }
  }

  // If neither email nor mobile is present, skip
  if (!email && !mobileWithoutCountryCode) {
    return null;
  }

  // Extract Name
  let name = findValue(['name', 'fullname', 'contactname', 'leadname', 'customer']);
  if (!name) {
    const firstName = findValue(['firstname', 'fname', 'first']);
    const lastName = findValue(['lastname', 'lname', 'last']);
    if (firstName || lastName) {
      name = `${firstName || ''} ${lastName || ''}`.trim();
    }
  }
  if (name) name = String(name).trim();

  // Extract Company
  let company = findValue(['company', 'companyname', 'organization', 'org', 'firm', 'employer']);
  if (company) company = String(company).trim();

  // Extract City, State, Country
  let city = findValue(['city', 'town', 'location']);
  if (city) city = String(city).trim();
  let state = findValue(['state', 'province']);
  if (state) state = String(state).trim();
  let country = findValue(['country', 'nation']);
  if (country) country = String(country).trim();

  // Extract Lead Owner
  let leadOwner = findValue(['owner', 'leadowner', 'agent', 'assignedto']);
  if (leadOwner) leadOwner = String(leadOwner).trim();

  // Extract Description
  let description = findValue(['description', 'remarks', 'comments', 'notes', 'message', 'msg']);
  if (description) description = String(description).trim();

  // Extract Possession Time
  let possessionTime = findValue(['possession', 'possessiontime', 'timeframe', 'when']);
  if (possessionTime) possessionTime = String(possessionTime).trim();

  // Extract Status & Map to Enum
  let rawStatus = findValue(['status', 'crmstatus', 'leadstatus', 'severity']);
  let crmStatus: 'GOOD_LEAD_FOLLOW_UP' | 'DID_NOT_CONNECT' | 'BAD_LEAD' | 'SALE_DONE' = 'GOOD_LEAD_FOLLOW_UP';
  if (rawStatus) {
    const s = String(rawStatus).toLowerCase();
    if (s.includes('notconnect') || s.includes('no answer') || s.includes('busy') || s.includes('disconnect') || s.includes('unreachable')) {
      crmStatus = 'DID_NOT_CONNECT';
    } else if (s.includes('bad') || s.includes('fake') || s.includes('junk') || s.includes('wrong') || s.includes('false')) {
      crmStatus = 'BAD_LEAD';
    } else if (s.includes('sale') || s.includes('closed') || s.includes('won') || s.includes('done') || s.includes('resolved')) {
      crmStatus = 'SALE_DONE';
    }
  }

  // Extract Data Source
  let rawSource = findValue(['source', 'leadsource', 'datasource']);
  let dataSource: any = null;
  if (rawSource) {
    const src = String(rawSource).toLowerCase().replace(/[\s_-]/g, '');
    if (src.includes('ondemand')) dataSource = 'leads_on_demand';
    else if (src.includes('meridian')) dataSource = 'meridian_tower';
    else if (src.includes('eden')) dataSource = 'eden_park';
    else if (src.includes('varah')) dataSource = 'varah_swamy';
    else if (src.includes('sarjapur')) dataSource = 'sarjapur_plots';
  }

  // Created At
  let createdAtVal = findValue(['createdat', 'date', 'datetime', 'time', 'timestamp']);
  let createdAt = new Date().toISOString().replace('T', ' ').substring(0, 19);
  if (createdAtVal) {
    const d = new Date(createdAtVal);
    if (!isNaN(d.getTime())) {
      createdAt = d.toISOString().replace('T', ' ').substring(0, 19);
    }
  }

  // Construct CRM Note with all other unmapped fields
  const mappedKeys = new Set([
    'name', 'email', 'mobile', 'phone', 'contact', 'cell', 'tel', 'company', 'city', 'state', 'country', 
    'owner', 'description', 'possession', 'status', 'source', 'date', 'datetime', 'time', 'timestamp',
    'first', 'last'
  ]);
  const notesParts: string[] = [];
  for (const key of keys) {
    const normalizedKey = key.toLowerCase();
    let isMapped = false;
    for (const mk of mappedKeys) {
      if (normalizedKey.includes(mk)) {
        isMapped = true;
        break;
      }
    }
    if (!isMapped) {
      notesParts.push(`${key}: ${record[key]}`);
    }
  }
  const crmNote = notesParts.length > 0 ? notesParts.join('\n') : null;

  return {
    created_at: createdAt,
    name: name || null,
    email: email || null,
    country_code: countryCode || null,
    mobile_without_country_code: mobileWithoutCountryCode || null,
    company: company || null,
    city: city || null,
    state: state || null,
    country: country || null,
    lead_owner: leadOwner || null,
    crm_status: crmStatus,
    crm_note: crmNote,
    data_source: dataSource || null,
    possession_time: possessionTime || null,
    description: description || null
  };
}
