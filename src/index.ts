import express, { Application } from 'express';
import cors from 'cors';
import dotenv from 'dotenv';
import routes from './routes/internalRoutes';

dotenv.config();

const app: Application = express();
const PORT = process.env.PORT || 3000;

// CORS configuration for frontend on port 3005
const corsOptions = {
  origin: ['http://localhost:3005', 'http://127.0.0.1:3005'],
  methods: ['GET', 'POST', 'PUT', 'DELETE', 'OPTIONS'],
  allowedHeaders: ['Content-Type', 'Authorization', 'x-api-key'],
  credentials: true
};

// Middleware
app.use(cors(corsOptions));
app.use(express.json());
app.use(express.urlencoded({ extended: true }));

// Routes
app.use('/api/internal', routes);

// Root route
app.get('/', (req, res) => {
    res.json({
        name: 'PPIT Center Hub API',
        version: '1.0.0',
        status: 'running'
    });
});

// Error handler
app.use((err: Error, req: any, res: any, next: any) => {
    console.error('Error:', err);
    res.status(500).json({
        error: 'Internal Server Error',
        message: err.message
    });
});

app.listen(PORT, () => {
    console.log(`PPIT Center Hub API server running on port ${PORT}`);
    console.log(`Environment: ${process.env.NODE_ENV || 'development'}`);
});

export default app;