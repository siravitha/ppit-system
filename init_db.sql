-- ============================================
-- PPIT System - Database Initialization Script
-- Database: ppit_center_db and ppit_sale_db
-- ============================================

-- สร้างฐานข้อมูล ppit_center_db
CREATE DATABASE ppit_center_db;

\c ppit_center_db

-- ตาราง company_info (ข้อมูลบริษัท)
CREATE TABLE IF NOT EXISTS company_info (
    id SERIAL PRIMARY KEY,
    company_name VARCHAR(255) NOT NULL,
    company_name_en VARCHAR(255),
    tax_id VARCHAR(13) UNIQUE NOT NULL,
    address TEXT,
    phone VARCHAR(50),
    email VARCHAR(100),
    website VARCHAR(255),
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

-- ตาราง partners (ข้อมูลคู่ค้า)
CREATE TABLE IF NOT EXISTS partners (
    id SERIAL PRIMARY KEY,
    partner_name VARCHAR(255) NOT NULL,
    partner_name_en VARCHAR(255),
    partner_code VARCHAR(50) UNIQUE NOT NULL,
    tax_id VARCHAR(13) UNIQUE,
    address TEXT,
    phone VARCHAR(50),
    email VARCHAR(100),
    partner_type VARCHAR(50) DEFAULT 'customer',
    credit_limit DECIMAL(15,2) DEFAULT 0,
    payment_terms INTEGER DEFAULT 0,
    is_active BOOLEAN DEFAULT true,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

-- ตาราง document_sequences (การจัดการลำดับเลขที่เอกสาร)
CREATE TABLE IF NOT EXISTS document_sequences (
    id SERIAL PRIMARY KEY,
    document_type VARCHAR(50) UNIQUE NOT NULL,
    prefix VARCHAR(20) NOT NULL DEFAULT 'PPIT',
    current_number INTEGER DEFAULT 1,
    last_used DATE DEFAULT CURRENT_DATE,
    format VARCHAR(50) DEFAULT 'PPIT-YYYYMMDD-00-XXXX',
    is_active BOOLEAN DEFAULT true,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

-- ข้อมูลตัวอย่างบริษัท
INSERT INTO company_info (company_name, company_name_en, tax_id, address, phone, email)
VALUES ('Pacific Plus IT Co., Ltd.', 'PPIT Company Limited', '1234567890123', '123/45 Phahon Yothin Road', '02-123-4567', 'info@ppit.co.th');

-- ข้อมูลตัวอย่างคู่ค้า B2B
INSERT INTO partners (partner_name, partner_name_en, partner_code, tax_id, address, phone, email, partner_type, credit_limit, payment_terms)
VALUES ('Sak Company Limited', 'Sak Company Limited', 'CUST-001', '9876543210000', '456/78 Sukhumvit Road', '02-987-6543', 'contact@sak.co.th', 'customer', 500000.00, 30);

-- ข้อมูลตัวอย่างคู่ค้า Government e-GP
INSERT INTO partners (partner_name, partner_name_en, partner_code, tax_id, address, phone, email, partner_type, credit_limit, payment_terms)
VALUES ('Test Municipal Office', 'Test Municipal Office', 'CUST-002', '1112223334444', '789/90 Phahon Yothin Road', '02-111-2222', 'contact@tambon.go.th', 'customer', 1000000.00, 60);

-- ข้อมูลตัวอย่างลำดับเอกสาร
INSERT INTO document_sequences (document_type, prefix, format)
VALUES 
('QT', 'PPIT', 'PPIT-YYYYMMDD-00-XXXX'),
('SO', 'PPIT', 'PPIT-YYYYMMDD-00-XXXX'),
('BL', 'PPIT', 'PPIT-YYYYMMDD-00-XXXX'),
('IV', 'PPIT', 'PPIT-YYYYMMDD-00-XXXX'),
('TX', 'PPIT', 'PPIT-YYYYMMDD-00-XXXX'),
('RC', 'PPIT', 'PPIT-YYYYMMDD-00-XXXX'),
('CN', 'PPIT', 'PPIT-YYYYMMDD-00-XXXX'),
('DN', 'PPIT', 'PPIT-YYYYMMDD-00-XXXX'),
('GR', 'PPIT', 'PPIT-YYYYMMDD-00-XXXX'),
('DO', 'PPIT', 'PPIT-YYYYMMDD-00-XXXX');

-- ============================================
-- สร้างฐานข้อมูล ppit_sale_db
-- ============================================

CREATE DATABASE ppit_sale_db;

\c ppit_sale_db

-- ตาราง sale_documents (เอกสารขาย)
CREATE TABLE IF NOT EXISTS sale_documents (
    id SERIAL PRIMARY KEY,
    document_number VARCHAR(50) UNIQUE NOT NULL,
    document_type VARCHAR(20) NOT NULL,
    partner_id INTEGER REFERENCES partners(id),
    customer_name VARCHAR(255) NOT NULL,
    customer_tax_id VARCHAR(13),
    customer_address TEXT,
    customer_phone VARCHAR(50),
    customer_email VARCHAR(100),
    document_date DATE NOT NULL,
    due_date DATE,
    total_amount DECIMAL(15,2) NOT NULL DEFAULT 0,
    subtotal DECIMAL(15,2) NOT NULL DEFAULT 0,
    vat_rate DECIMAL(5,2) NOT NULL DEFAULT 7,
    vat_amount DECIMAL(15,2) NOT NULL DEFAULT 0,
    discount_amount DECIMAL(15,2) NOT NULL DEFAULT 0,
    grand_total DECIMAL(15,2) NOT NULL DEFAULT 0,
    paid_amount DECIMAL(15,2) NOT NULL DEFAULT 0,
    status VARCHAR(20) DEFAULT 'draft',
    created_by VARCHAR(100),
    approved_by VARCHAR(100),
    approved_at TIMESTAMP,
    notes TEXT,
    reference_document VARCHAR(50),
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

-- ตาราง sale_document_items (รายการสินค้าในเอกสาร)
CREATE TABLE IF NOT EXISTS sale_document_items (
    id SERIAL PRIMARY KEY,
    document_id INTEGER NOT NULL REFERENCES sale_documents(id) ON DELETE CASCADE,
    product_code VARCHAR(50),
    product_name VARCHAR(255) NOT NULL,
    product_type VARCHAR(50),
    quantity DECIMAL(10,2) NOT NULL DEFAULT 1,
    unit_price DECIMAL(15,2) NOT NULL DEFAULT 0,
    discount_percent DECIMAL(5,2) NOT NULL DEFAULT 0,
    vat_rate DECIMAL(5,2) NOT NULL DEFAULT 7,
    amount DECIMAL(15,2) NOT NULL DEFAULT 0,
    serial_numbers TEXT,
    warranty_period INTEGER,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

-- ตาราง sale_payments (การรับชำระเงิน)
CREATE TABLE IF NOT EXISTS sale_payments (
    id SERIAL PRIMARY KEY,
    document_id INTEGER NOT NULL REFERENCES sale_documents(id) ON DELETE CASCADE,
    payment_date DATE NOT NULL,
    payment_amount DECIMAL(15,2) NOT NULL,
    payment_method VARCHAR(50) DEFAULT 'cash',
    reference_number VARCHAR(100),
    notes TEXT,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

-- ============================================
-- สร้างฐานข้อมูล ppit_sale_db
-- ============================================

CREATE DATABASE ppit_sale_db;

\c ppit_sale_db

-- ตาราง sale_documents (เอกสารขาย)
CREATE TABLE IF NOT EXISTS sale_documents (
    id SERIAL PRIMARY KEY,
    document_number VARCHAR(50) UNIQUE NOT NULL,
    document_type VARCHAR(20) NOT NULL,
    partner_id INTEGER REFERENCES partners(id),
    customer_name VARCHAR(255) NOT NULL,
    customer_tax_id VARCHAR(13),
    customer_address TEXT,
    customer_phone VARCHAR(50),
    customer_email VARCHAR(100),
    document_date DATE NOT NULL,
    due_date DATE,
    total_amount DECIMAL(15,2) NOT NULL DEFAULT 0,
    subtotal DECIMAL(15,2) NOT NULL DEFAULT 0,
    vat_rate DECIMAL(5,2) NOT NULL DEFAULT 7,
    vat_amount DECIMAL(15,2) NOT NULL DEFAULT 0,
    discount_amount DECIMAL(15,2) NOT NULL DEFAULT 0,
    grand_total DECIMAL(15,2) NOT NULL DEFAULT 0,
    paid_amount DECIMAL(15,2) NOT NULL DEFAULT 0,
    status VARCHAR(20) DEFAULT 'draft',
    created_by VARCHAR(100),
    approved_by VARCHAR(100),
    approved_at TIMESTAMP,
    notes TEXT,
    reference_document VARCHAR(50),
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

-- ตาราง sale_document_items (รายการสินค้าในเอกสาร)
CREATE TABLE IF NOT EXISTS sale_document_items (
    id SERIAL PRIMARY KEY,
    document_id INTEGER NOT NULL REFERENCES sale_documents(id) ON DELETE CASCADE,
    product_code VARCHAR(50),
    product_name VARCHAR(255) NOT NULL,
    product_type VARCHAR(50),
    quantity DECIMAL(10,2) NOT NULL DEFAULT 1,
    unit_price DECIMAL(15,2) NOT NULL DEFAULT 0,
    discount_percent DECIMAL(5,2) NOT NULL DEFAULT 0,
    vat_rate DECIMAL(5,2) NOT NULL DEFAULT 7,
    amount DECIMAL(15,2) NOT NULL DEFAULT 0,
    serial_numbers TEXT,
    warranty_period INTEGER,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

-- ตาราง sale_payments (การรับชำระเงิน)
CREATE TABLE IF NOT EXISTS sale_payments (
    id SERIAL PRIMARY KEY,
    document_id INTEGER NOT NULL REFERENCES sale_documents(id) ON DELETE CASCADE,
    payment_date DATE NOT NULL,
    payment_amount DECIMAL(15,2) NOT NULL,
    payment_method VARCHAR(50) DEFAULT 'cash',
    reference_number VARCHAR(100),
    notes TEXT,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

-- ============================================
-- สร้าง User สำหรับ AI Assistant
-- ============================================

\c postgres

-- สร้าง user sale_ai_readonly
DO $$
BEGIN
    IF NOT EXISTS (SELECT FROM pg_catalog.pg_roles WHERE rolname = 'sale_ai_readonly') THEN
        CREATE ROLE sale_ai_readonly LOGIN PASSWORD 'SaleAiReadOnly@2026';
    END IF;
END
$$;

-- ให้สิทธิ์ SELECT ใน ppit_sale_db
GRANT CONNECT ON DATABASE ppit_sale_db TO sale_ai_readonly;

\c ppit_sale_db
GRANT USAGE ON SCHEMA public TO sale_ai_readonly;
GRANT SELECT ON ALL TABLES IN SCHEMA public TO sale_ai_readonly;
ALTER DEFAULT PRIVILEGES IN SCHEMA public GRANT SELECT ON TABLES TO sale_ai_readonly;

-- ============================================
-- End of Initialization Script
-- ============================================