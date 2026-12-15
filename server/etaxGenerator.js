/**
 * Offline ETDA Thai e-Tax Invoice / e-Receipt XML (CrossIndustryInvoice v2.0) Generator
 * Guideline: ER3-2560 (Electronic Transactions Development Agency, Thailand)
 */

function escXml(val) {
  return String(val ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;');
}

function round2(n) {
  const num = Number(n);
  if (!Number.isFinite(num)) return '0.00';
  return (Math.round((num + Number.EPSILON) * 100) / 100).toFixed(2);
}

function normalizeBranchCode(raw) {
  const s = String(raw || '').trim();
  if (!s || s.includes('สำนักงานใหญ่')) return '00000';
  const digits = s.replace(/\D/g, '');
  if (!digits) return '00000';
  return digits.padStart(5, '0').slice(-5);
}

function normalizeTaxId(raw) {
  return String(raw || '').replace(/\D/g, '').padStart(13, '0').slice(0, 13);
}

const ETDA_DOC_META = {
  TX: { typeCode: '388', name: 'ใบกำกับภาษี', rootTag: 'rsm:TaxInvoice_CrossIndustryInvoice' },
  RC: { typeCode: 'T01', name: 'ใบเสร็จรับเงิน', rootTag: 'rsm:Receipt_CrossIndustryInvoice' },
  CN: { typeCode: '81', name: 'ใบลดหนี้', rootTag: 'rsm:DebitCreditNote_CrossIndustryInvoice' },
  DN: { typeCode: '80', name: 'ใบเพิ่มหนี้', rootTag: 'rsm:DebitCreditNote_CrossIndustryInvoice' },
  IV: { typeCode: '380', name: 'ใบแจ้งหนี้', rootTag: 'rsm:TaxInvoice_CrossIndustryInvoice' }
};

function buildEtaxXml(doc, items = [], settings = {}) {
  const meta = ETDA_DOC_META[doc.doc_type] || ETDA_DOC_META.TX;
  const root = meta.rootTag;
  const isoDate = `${doc.doc_date || new Date().toISOString().slice(0, 10)}T00:00:00`;

  const sellerName = settings.company_name || 'ห้างหุ้นส่วนจำกัด แปซิฟิก พลัส ไอที';
  const sellerTaxId = normalizeTaxId(settings.company_tax_id || '0000000000000');
  const sellerBranch = normalizeBranchCode(settings.company_branch);
  const sellerAddr = [
    settings.company_address_line || settings.company_address || '',
    settings.company_address_subdistrict || '',
    settings.company_address_district || '',
    settings.company_address_province || '',
    settings.company_address_postal_code || ''
  ]
    .filter(Boolean)
    .join(' ');
  const sellerPostal = settings.company_address_postal_code || '10000';

  const buyerName = doc.customer_name || 'ลูกค้าทั่วไป';
  const buyerTaxId = normalizeTaxId(doc.customer_tax_id || '');
  const buyerBranch = normalizeBranchCode(doc.customer_branch);
  const buyerAddr = doc.customer_address || '-';

  const vatRate = doc.vat_mode === 'none' ? 0 : Number(doc.vat_rate ?? 7);

  const lineItemsXml = (items || [])
    .map((it, idx) => {
      const lineNo = it.line_no || idx + 1;
      const qty = Number(it.qty || 1);
      const unitPrice = round2(it.unit_price || 0);
      const lineTotal = round2(it.line_total || 0);
      const itemVatRate = it.is_vat_exempt || doc.vat_mode === 'none' ? '0.00' : round2(vatRate);
      const itemVatAmt =
        it.is_vat_exempt || doc.vat_mode === 'none'
          ? '0.00'
          : round2((Number(lineTotal) * Number(itemVatRate)) / (doc.vat_mode === 'inclusive' ? 100 + Number(itemVatRate) : 100));

      return `
      <ram:IncludedSupplyChainTradeLineItem>
        <ram:AssociatedDocumentLineDocument>
          <ram:LineID>${lineNo}</ram:LineID>
        </ram:AssociatedDocumentLineDocument>
        <ram:SpecifiedTradeProduct>
          ${it.sku ? `<ram:ID>${escXml(it.sku)}</ram:ID>` : ''}
          <ram:Name>${escXml(it.item_name)}</ram:Name>
          ${it.description ? `<ram:Description>${escXml(it.description)}</ram:Description>` : ''}
        </ram:SpecifiedTradeProduct>
        <ram:SpecifiedLineTradeAgreement>
          <ram:GrossPriceProductTradePrice>
            <ram:ChargeAmount>${unitPrice}</ram:ChargeAmount>
          </ram:GrossPriceProductTradePrice>
        </ram:SpecifiedLineTradeAgreement>
        <ram:SpecifiedLineTradeDelivery>
          <ram:BilledQuantity unitCode="EA">${qty}</ram:BilledQuantity>
        </ram:SpecifiedLineTradeDelivery>
        <ram:SpecifiedLineTradeSettlement>
          <ram:ApplicableTradeTax>
            <ram:TypeCode>VAT</ram:TypeCode>
            <ram:CalculatedRate>${itemVatRate}</ram:CalculatedRate>
            <ram:BasisAmount>${lineTotal}</ram:BasisAmount>
            <ram:CalculatedAmount>${itemVatAmt}</ram:CalculatedAmount>
          </ram:ApplicableTradeTax>
          <ram:SpecifiedTradeSettlementLineMonetarySummation>
            <ram:TaxTotalAmount>${itemVatAmt}</ram:TaxTotalAmount>
            <ram:NetLineTotalAmount>${lineTotal}</ram:NetLineTotalAmount>
            <ram:NetIncludingTaxesLineTotalAmount>${round2(Number(lineTotal) + (doc.vat_mode === 'exclusive' ? Number(itemVatAmt) : 0))}</ram:NetIncludingTaxesLineTotalAmount>
          </ram:SpecifiedTradeSettlementLineMonetarySummation>
        </ram:SpecifiedLineTradeSettlement>
      </ram:IncludedSupplyChainTradeLineItem>`;
    })
    .join('');

  return `<?xml version="1.0" encoding="UTF-8"?>
<${root}
  xmlns:ram="urn:etda:uncefact:data:standard:TaxInvoice_ReusableAggregateBusinessInformationEntity:2"
  xmlns:rsm="urn:etda:uncefact:data:standard:TaxInvoice_CrossIndustryInvoice:2">
  <rsm:ExchangedDocumentContext>
    <ram:GuidelineSpecifiedDocumentContextParameter>
      <ram:ID schemeAgencyID="ETDA" schemeVersionID="v2.0">ER3-2560</ram:ID>
    </ram:GuidelineSpecifiedDocumentContextParameter>
  </rsm:ExchangedDocumentContext>
  <rsm:ExchangedDocument>
    <ram:ID>${escXml(doc.doc_number)}</ram:ID>
    <ram:Name>${escXml(meta.name)}</ram:Name>
    <ram:TypeCode>${meta.typeCode}</ram:TypeCode>
    <ram:IssueDateTime>${isoDate}</ram:IssueDateTime>
    ${doc.subject ? `<ram:Purpose>${escXml(doc.subject)}</ram:Purpose>` : ''}
  </rsm:ExchangedDocument>
  <rsm:SupplyChainTradeTransaction>
    <ram:ApplicableHeaderTradeAgreement>
      ${doc.reference_no ? `<ram:BuyerOrderReferencedDocument><ram:IssuerAssignedID>${escXml(doc.reference_no)}</ram:IssuerAssignedID></ram:BuyerOrderReferencedDocument>` : ''}
      <ram:SellerTradeParty>
        <ram:Name>${escXml(sellerName)}</ram:Name>
        <ram:SpecifiedTaxRegistration>
          <ram:ID schemeID="TXID">${escXml(sellerTaxId)}${escXml(sellerBranch)}</ram:ID>
        </ram:SpecifiedTaxRegistration>
        <ram:PostalTradeAddress>
          <ram:PostcodeCode>${escXml(sellerPostal)}</ram:PostcodeCode>
          <ram:LineOne>${escXml(sellerAddr || sellerName)}</ram:LineOne>
          <ram:CountryID>TH</ram:CountryID>
        </ram:PostalTradeAddress>
      </ram:SellerTradeParty>
      <ram:BuyerTradeParty>
        <ram:Name>${escXml(buyerName)}</ram:Name>
        <ram:SpecifiedTaxRegistration>
          <ram:ID schemeID="${buyerTaxId !== '0000000000000' ? 'TXID' : 'OTHR'}">${escXml(buyerTaxId)}${escXml(buyerBranch)}</ram:ID>
        </ram:SpecifiedTaxRegistration>
        <ram:PostalTradeAddress>
          <ram:LineOne>${escXml(buyerAddr)}</ram:LineOne>
          <ram:CountryID>TH</ram:CountryID>
        </ram:PostalTradeAddress>
      </ram:BuyerTradeParty>
    </ram:ApplicableHeaderTradeAgreement>
    <ram:ApplicableHeaderTradeDelivery>
      <ram:ActualDeliverySupplyChainEvent>
        <ram:OccurrenceDateTime>${isoDate}</ram:OccurrenceDateTime>
      </ram:ActualDeliverySupplyChainEvent>
    </ram:ApplicableHeaderTradeDelivery>
    <ram:ApplicableHeaderTradeSettlement>
      <ram:InvoiceCurrencyCode>THB</ram:InvoiceCurrencyCode>
      <ram:ApplicableTradeTax>
        <ram:TypeCode>VAT</ram:TypeCode>
        <ram:CalculatedRate>${round2(vatRate)}</ram:CalculatedRate>
        <ram:BasisAmount>${round2(doc.price_before_vat)}</ram:BasisAmount>
        <ram:CalculatedAmount>${round2(doc.vat_amount)}</ram:CalculatedAmount>
      </ram:ApplicableTradeTax>
      <ram:SpecifiedTradeSettlementHeaderMonetarySummation>
        <ram:LineTotalAmount>${round2(doc.subtotal)}</ram:LineTotalAmount>
        <ram:AllowanceTotalAmount>${round2(doc.discount_amount)}</ram:AllowanceTotalAmount>
        <ram:TaxBasisTotalAmount>${round2(doc.price_before_vat)}</ram:TaxBasisTotalAmount>
        <ram:TaxTotalAmount currencyID="THB">${round2(doc.vat_amount)}</ram:TaxTotalAmount>
        <ram:GrandTotalAmount currencyID="THB">${round2(doc.grand_total)}</ram:GrandTotalAmount>
      </ram:SpecifiedTradeSettlementHeaderMonetarySummation>
    </ram:ApplicableHeaderTradeSettlement>${lineItemsXml}
  </rsm:SupplyChainTradeTransaction>
</${root}>`;
}

module.exports = { buildEtaxXml };
