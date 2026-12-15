import { dbQuery } from '../config/database';

export interface Partner {
    id: number;
    partner_name: string;
    partner_name_en?: string;
    partner_code: string;
    tax_id?: string;
    address?: string;
    phone?: string;
    email?: string;
    partner_type: string;
    credit_limit: number;
    payment_terms: number;
    is_active: boolean;
    created_at: string;
    updated_at: string;
}

export const searchPartner = async (
    partnerName?: string,
    taxId?: string,
    partnerCode?: string
): Promise<Partner[]> => {
    let query = `
        SELECT id, partner_name, partner_name_en, partner_code, 
               tax_id, address, phone, email, partner_type,
               credit_limit, payment_terms, is_active,
               created_at, updated_at
        FROM partners 
        WHERE is_active = true
    `;
    const params: any[] = [];
    
    if (partnerName) {
        query += ` AND partner_name ILIKE $${params.length + 1}`;
        params.push(`%${partnerName}%`);
    }
    
    if (taxId) {
        query += ` AND tax_id = $${params.length + 1}`;
        params.push(taxId);
    }
    
    if (partnerCode) {
        query += ` AND partner_code = $${params.length + 1}`;
        params.push(partnerCode);
    }
    
    query += ` ORDER BY partner_name`;
    
    const result = await dbQuery(query, params);
    return result.rows;
};

export const getPartnerById = async (id: number): Promise<Partner | null> => {
    const result = await dbQuery(
        `SELECT id, partner_name, partner_name_en, partner_code, 
                tax_id, address, phone, email, partner_type,
                credit_limit, payment_terms, is_active,
                created_at, updated_at
         FROM partners 
         WHERE id = $1 AND is_active = true`,
        [id]
    );
    return result.rows[0] || null;
};