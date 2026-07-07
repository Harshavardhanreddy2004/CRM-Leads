import { describe, it, expect } from 'vitest';
import { CRMLeadSchema, LeadStatusSchema, DataSourceSchema } from './ai.js';

describe('GrowEasy CRM Lead Schema Validation', () => {
  it('should successfully validate a fully valid lead', () => {
    const validLead = {
      created_at: '2026-05-13 14:20:48',
      name: 'John Doe',
      email: 'john.doe@example.com',
      country_code: '+91',
      mobile_without_country_code: '9876543210',
      company: 'GrowEasy',
      city: 'Mumbai',
      state: 'Maharashtra',
      country: 'India',
      lead_owner: 'test@gmail.com',
      crm_status: 'GOOD_LEAD_FOLLOW_UP',
      crm_note: 'Client is asking to reschedule demo',
      data_source: 'leads_on_demand',
      possession_time: 'immediate',
      description: 'Interested in CRM tools'
    };

    const result = CRMLeadSchema.safeParse(validLead);
    expect(result.success).toBe(true);
    if (result.success) {
      expect(result.data.crm_status).toBe('GOOD_LEAD_FOLLOW_UP');
      expect(result.data.data_source).toBe('leads_on_demand');
    }
  });

  it('should fail validation on invalid CRM status values', () => {
    const invalidStatusLead = {
      created_at: '2026-05-13 14:20:48',
      crm_status: 'INVALID_STATUS_VALUE' // status not in the enum
    };

    const result = CRMLeadSchema.safeParse(invalidStatusLead);
    expect(result.success).toBe(false);
  });

  it('should allow valid CRM status values', () => {
    const allowedStatuses = ['GOOD_LEAD_FOLLOW_UP', 'DID_NOT_CONNECT', 'BAD_LEAD', 'SALE_DONE'];
    
    allowedStatuses.forEach(status => {
      const result = LeadStatusSchema.safeParse(status);
      expect(result.success).toBe(true);
    });
  });

  it('should allow valid and empty data source values', () => {
    const allowedSources = ['leads_on_demand', 'meridian_tower', 'eden_park', 'varah_swamy', 'sarjapur_plots'];
    allowedSources.forEach(source => {
      const result = DataSourceSchema.safeParse(source);
      expect(result.success).toBe(true);
    });

    const emptyResult = DataSourceSchema.safeParse('');
    expect(emptyResult.success).toBe(true);

    const nullResult = DataSourceSchema.safeParse(null);
    expect(nullResult.success).toBe(true);
  });

  it('should default optional fields to null if not provided', () => {
    const minimalLead = {
      created_at: '2026-05-13 14:20:48',
      crm_status: 'GOOD_LEAD_FOLLOW_UP'
    };

    const result = CRMLeadSchema.safeParse(minimalLead);
    expect(result.success).toBe(true);
    if (result.success) {
      expect(result.data.name).toBeNull();
      expect(result.data.email).toBeNull();
      expect(result.data.company).toBeNull();
    }
  });
});
