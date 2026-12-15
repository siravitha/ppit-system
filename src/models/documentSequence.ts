import { dbQuery } from '../config/database';

export interface DocumentSequence {
    id: number;
    document_type: string;
    prefix: string;
    current_number: number;
    last_used: string;
    format: string;
    is_active: boolean;
    created_at: string;
    updated_at: string;
}

export const generateDocumentNumber = async (documentType: string): Promise<string> => {
    const today = new Date();
    const dateStr = today.getFullYear().toString() + 
                   (today.getMonth() + 1).toString().padStart(2, '0') + 
                   today.getDate().toString().padStart(2, '0');
    
    const now = new Date();
    // ตัด timezone offset เพื่อให้ last_used เป็นวันนี้จริงๆ
    now.setMinutes(now.getMinutes() - now.getTimezoneOffset());
    
    // เริ่ม transaction
    await dbQuery('BEGIN');
    
    try {
        // ตรวจสอบว่ามี document_type นี้หรือไม่
        let sequence = await dbQuery(
            `SELECT id, current_number, last_used, format 
             FROM document_sequences 
             WHERE document_type = $1 AND is_active = true
             FOR UPDATE`,
            [documentType]
        );
        
        if (sequence.rows.length === 0) {
            await dbQuery('ROLLBACK');
            throw new Error(`Document type '${documentType}' not found`);
        }
        
        const seq = sequence.rows[0];
        
        // ตรวจสอบว่าต้อง reset หรือไม่ (ถ้า last_used ไม่ใช่วันนี้)
        const lastUsedDate = new Date(seq.last_used);
        lastUsedDate.setMinutes(lastUsedDate.getMinutes() - lastUsedDate.getTimezoneOffset());
        
        const resetSequence = lastUsedDate.getDate() !== today.getDate() ||
                             lastUsedDate.getMonth() !== today.getMonth() ||
                             lastUsedDate.getFullYear() !== today.getFullYear();
        
        let newNumber = resetSequence ? 1 : seq.current_number + 1;
        
        // อัปเดต sequence
        await dbQuery(
            `UPDATE document_sequences 
             SET current_number = $1, last_used = $2 
             WHERE id = $3`,
            [newNumber, today.toISOString().split('T')[0], seq.id]
        );
        
        await dbQuery('COMMIT');
        
        // สร้างเลขที่เอกสาร (PPIT-YYYYMMDD-00-XXXX)
        const numberStr = newNumber.toString().padStart(4, '0');
        return `PPIT-${dateStr}-00-${numberStr}`;
        
    } catch (error) {
        await dbQuery('ROLLBACK');
        throw error;
    }
};

export const getDocumentSequence = async (documentType: string): Promise<DocumentSequence | null> => {
    const result = await dbQuery(
        `SELECT id, document_type, prefix, current_number, last_used, format, is_active, created_at, updated_at 
         FROM document_sequences 
         WHERE document_type = $1`,
        [documentType]
    );
    return result.rows[0] || null;
};