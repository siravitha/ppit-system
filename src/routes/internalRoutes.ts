import { Router, Request, Response } from 'express';
import { searchPartner } from '../models/partner';
import { generateDocumentNumber } from '../models/documentSequence';
import { apiKeyMiddleware } from '../middleware/apiKey';

const router = Router();

// GET /api/internal/partners - ค้นหาคู่ค้า
router.get('/partners', apiKeyMiddleware, async (req: Request, res: Response) => {
    try {
        const { partner_name, tax_id, partner_code } = req.query;
        
        const partners = await searchPartner(
            partner_name as string,
            tax_id as string,
            partner_code as string
        );
        
        res.json({
            success: true,
            data: partners,
            count: partners.length
        });
        
    } catch (error) {
        console.error('Error searching partners:', error);
        res.status(500).json({
            success: false,
            error: 'Internal Server Error',
            message: (error as Error).message
        });
    }
});

// POST /api/internal/documents/generate-number - สร้างเลขที่เอกสาร
router.post('/documents/generate-number', apiKeyMiddleware, async (req: Request, res: Response) => {
    try {
        const { document_type } = req.body;
        
        if (!document_type) {
            return res.status(400).json({
                success: false,
                error: 'Bad Request',
                message: 'document_type is required'
            });
        }
        
        const documentNumber = await generateDocumentNumber(document_type);
        
        res.json({
            success: true,
            data: {
                document_type,
                document_number: documentNumber
            }
        });
        
    } catch (error) {
        console.error('Error generating document number:', error);
        res.status(500).json({
            success: false,
            error: 'Internal Server Error',
            message: (error as Error).message
        });
    }
});

export default router;