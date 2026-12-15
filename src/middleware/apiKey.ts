import { Request, Response, NextFunction } from 'express';
import config from '../config/config';

export interface AuthRequest extends Request {
    apiKey?: string;
}

export const apiKeyMiddleware = (req: AuthRequest, res: Response, next: NextFunction) => {
    const apiKey = req.headers['x-api-key'] as string;
    
    if (!apiKey) {
        return res.status(401).json({ 
            error: 'Unauthorized', 
            message: 'API key is required' 
        });
    }
    
    if (apiKey !== config.INTERNAL_API_SECRET) {
        return res.status(403).json({ 
            error: 'Forbidden', 
            message: 'Invalid API key' 
        });
    }
    
    next();
};