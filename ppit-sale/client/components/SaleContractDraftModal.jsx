import React, { useEffect, useState } from 'react';
import { X, Printer, RotateCcw, FileSignature } from 'lucide-react';
import { apiRequest } from '../../../client/src/api';
import { formatCurrency, formatThaiDate } from '../../../client/src/utils/format';
import { buildPartnerFullAddress } from '../../../client/src/components/PartnerPicker';
import { fetchSaleSettings } from '../../../client/src/utils/centralData';
import { numberToThaiBahtText } from '../utils/saleCalc';
import { escapePrintHtml as esc } from '../utils/printLayout';
import ConfirmModal, { useUnsavedGuard, shouldMarkDirty } from '../../../client/src/components/ConfirmModal';

function detectDefaultContractMode(d) {
  if (!d) return 'sale';
  if (d.billing_mode === 'rental_equipment') return 'rental';
  if (d.billing_mode === 'rental_software') return 'software_rental';
  if (d.billing_mode === 'milestone') return 'service';
  return 'sale';
}

function buildDefaultContractData(detail, settings, companyAddress, modeOverride) {
  const d = detail || {};
  const orgName = settings?.company_name || 'ห้างหุ้นส่วนจำกัด แปซิฟิก พลัส ไอที';
  const orgTaxId = settings?.company_tax_id || '-';
  const contractMode = modeOverride || detectDefaultContractMode(d);
  const isEquipRental = contractMode === 'rental';
  const isSoftRental = contractMode === 'software_rental';
  const isHirePurchase = contractMode === 'hire_purchase';
  const isService = contractMode === 'service';
  const isRentalOrHP = isEquipRental || isSoftRental || isHirePurchase;

  const party1Role = isHirePurchase
    ? 'ผู้ให้เช่าซื้อ'
    : isEquipRental || isSoftRental
      ? 'ผู้ให้เช่า'
      : 'ผู้รับจ้าง / ผู้ขาย';
  const party2Role = isHirePurchase
    ? 'ผู้เช่าซื้อ'
    : isEquipRental || isSoftRental
      ? 'ผู้เช่า'
      : 'ผู้ว่าจ้าง / ผู้ซื้อ';

  const contractTitle = isHirePurchase
    ? 'สัญญาเช่าซื้ออุปกรณ์คอมพิวเตอร์และเครือข่าย'
    : isEquipRental
      ? 'สัญญาเช่าอุปกรณ์คอมพิวเตอร์และเครือข่าย'
      : isSoftRental
        ? 'สัญญาอนุญาตให้ใช้สิทธิและบริการซอฟต์แวร์'
        : isService
          ? 'สัญญาจ้างทำของและส่งมอบงาน'
          : 'สัญญาซื้อขายสินค้าและบริการ';

  const months = Number(d.contract_months || 1);
  const periodStr =
    isRentalOrHP && d.rental_start_date
      ? `ตั้งแต่วันที่ ${formatThaiDate(d.rental_start_date)} ถึงวันที่ ${formatThaiDate(d.rental_end_date || '')} รวมระยะเวลา ${months} เดือน โดยในวันทำสัญญานี้ ${party1Role} ได้ส่งมอบและ ${party2Role} ได้ตรวจรับมอบทรัพย์สินที่${isHirePurchase ? 'เช่าซื้อ' : 'เช่า'}ตามเอกสารแนบท้าย (ผนวก ก.) ครบถ้วนในสภาพเรียบร้อยใช้การได้ดีแล้ว`
      : isRentalOrHP
        ? `มีกำหนดระยะเวลา ${months} เดือน นับแต่วันที่ส่งมอบและตรวจรับเรียบร้อย โดยเมื่อส่งมอบแล้วให้ถือว่า ${party2Role} ได้ตรวจรับทรัพย์สินในสภาพเรียบร้อยใช้การได้ดีแล้ว`
        : d.due_date
          ? `กำหนดส่งมอบงาน/สินค้าภายในวันที่ ${formatThaiDate(d.due_date)}`
          : 'กำหนดส่งมอบภายใน 30 วัน นับถัดจากวันลงนามในสัญญา';

  const schedCount = Array.isArray(d.schedules) ? d.schedules.length : 0;
  const monthlyGross =
    schedCount > 0 && Number(d.schedules[0]?.amount) > 0 && Number(d.onetime_subtotal || 0) === 0
      ? Number(d.schedules[0].amount)
      : d.vat_mode === 'exclusive'
        ? Number(d.monthly_subtotal || 0) * (1 + Number(d.vat_rate || 7) / 100)
        : Number(d.monthly_subtotal || 0);
  const firstDueText =
    schedCount > 0 && d.schedules[0]?.due_date
      ? `เริ่มชำระงวดแรกภายในวันที่ ${formatThaiDate(d.schedules[0].due_date)} และงวดถัดไปชำระทุกเดือนตามกำหนดในเอกสารแนบท้าย (ผนวก ข.) จนกว่าจะครบถ้วน`
      : 'เริ่มชำระงวดแรกในวันทำสัญญาหรือตามใบแจ้งหนี้ และชำระงวดถัดไปเป็นรายเดือนจนกว่าจะครบถ้วน';
  const whtLawRef = isHirePurchase
    ? ''
    : isEquipRental
      ? ' (คำสั่งกรมสรรพากร ที่ ท.ป. 4/2528 ข้อ 6 ค่าเช่าทรัพย์สิน)'
      : ' (คำสั่งกรมสรรพากร ที่ ท.ป. 4/2528 ข้อ 8 ค่าบริการ/ค่าจ้างทำของ)';

  const payClause = isRentalOrHP
    ? `${party2Role}ตกลงชำระค่า${isHirePurchase ? 'เช่าซื้อ' : 'เช่าและค่าบริการ'}รวมตลอดสัญญาเป็นเงินทั้งสิ้น ${formatCurrency(d.grand_total)} บาท (${numberToThaiBahtText(d.grand_total)}) ซึ่งรวมภาษีมูลค่าเพิ่มอัตรา ${Number(d.vat_rate || 7)}% ตามประมวลรัษฎากรแล้ว โดยแบ่งชำระเป็นรายงวด จำนวน ${schedCount || months} งวด งวดละ ${formatCurrency(monthlyGross)} บาท/เดือน ${firstDueText} โดยชำระ ณ ที่ตั้งสำนักงานหรือโอนเข้าบัญชีธนาคารของ${party1Role}${!isHirePurchase && Number(d.wht_rate) > 0 ? ` ทั้งนี้${party2Role}มีหน้าที่หักภาษีเงินได้ ณ ที่จ่ายในอัตราร้อยละ ${d.wht_rate} ของค่าบริการก่อนภาษีมูลค่าเพิ่ม${whtLawRef} และออกหนังสือรับรองการหักภาษี ณ ที่จ่ายตามมาตรา 50 ทวิ แห่งประมวลรัษฎากรให้แก่${party1Role}` : ''}`
    : `${party2Role}ตกลงชำระค่าสินค้า/ค่าจ้างรวมเป็นเงินทั้งสิ้น ${formatCurrency(d.grand_total)} บาท (${numberToThaiBahtText(d.grand_total)}) ซึ่งรวมภาษีมูลค่าเพิ่มอัตรา ${Number(d.vat_rate || 7)}% ตามประมวลรัษฎากรแล้ว${schedCount > 0 ? ` โดยแบ่งชำระเป็น ${schedCount} งวด ตามรายละเอียดในเอกสารแนบท้าย (ผนวก ข.)` : ' ชำระเงินหลังส่งมอบและตรวจรับเรียบร้อยภายในกำหนดเครดิตที่ตกลงไว้'}${Number(d.wht_rate) > 0 ? ` โดยหักภาษี ณ ที่จ่ายร้อยละ ${d.wht_rate}${whtLawRef} พร้อมออกหนังสือรับรองตามมาตรา 50 ทวิ` : ''}`;

  const itemCount = Array.isArray(d.items) ? d.items.length : 0;
  const clause1 = isHirePurchase
    ? `โดยอาศัยบทบัญญัติแห่งประมวลกฎหมายแพ่งและพาณิชย์ ลักษณะ 5 (เช่าซื้อ) มาตรา 572 ${party1Role}ตกลงให้เช่าซื้อ และ${party2Role}ตกลงเช่าซื้อครุภัณฑ์/อุปกรณ์ ตามโครงการ "${d.subject || d.doc_number}" จำนวน ${itemCount} รายการ ตามรายละเอียดคุณลักษณะ จำนวน และหมายเลขเครื่อง (ถ้ามี) ที่ระบุไว้ในเอกสารแนบท้าย (ผนวก ก.) ซึ่งถือเป็นส่วนหนึ่งของสัญญานี้`
    : isEquipRental || isSoftRental
      ? `โดยอาศัยบทบัญญัติแห่งประมวลกฎหมายแพ่งและพาณิชย์ ลักษณะ 4 (เช่าทรัพย์) มาตรา 537 ${party1Role}ตกลงให้เช่า และ${party2Role}ตกลงเช่า${isSoftRental ? 'สิทธิการใช้งานซอฟต์แวร์และบริการตามพระราชบัญญัติลิขสิทธิ์ พ.ศ. 2537 และที่แก้ไขเพิ่มเติม' : 'ครุภัณฑ์/อุปกรณ์'} ตามโครงการ "${d.subject || d.doc_number}" จำนวน ${itemCount} รายการ ตามรายละเอียดคุณลักษณะและจำนวนที่ระบุไว้ในเอกสารแนบท้าย (ผนวก ก.) ซึ่งถือเป็นส่วนหนึ่งของสัญญานี้`
      : isService
        ? `โดยอาศัยบทบัญญัติแห่งประมวลกฎหมายแพ่งและพาณิชย์ ลักษณะ 7 (จ้างทำของ) มาตรา 587 ${party1Role}ตกลงรับจ้างดำเนินการและส่งมอบงานโครงการ "${d.subject || d.doc_number}" จำนวน ${itemCount} รายการ ตามรายละเอียดคุณลักษณะและราคาที่ระบุไว้ในเอกสารแนบท้าย (ผนวก ก.) ซึ่งถือเป็นส่วนหนึ่งของสัญญานี้`
        : `โดยอาศัยบทบัญญัติแห่งประมวลกฎหมายแพ่งและพาณิชย์ ลักษณะ 1 (ซื้อขาย) มาตรา 453 ${party1Role}ตกลงขายและส่งมอบสินค้า/บริการ ตามโครงการ "${d.subject || d.doc_number}" จำนวน ${itemCount} รายการ ตามรายละเอียดคุณลักษณะและราคาที่ระบุไว้ในเอกสารแนบท้าย (ผนวก ก.) ซึ่งถือเป็นส่วนหนึ่งของสัญญานี้`;

  const clause4 = isHirePurchase
    ? `การรับประกันคุณภาพทรัพย์สินที่เช่าซื้อให้เป็นไปตามเงื่อนไขที่บริษัทผู้ผลิตสินค้ากำหนด และ${party2Role}ตกลงดูแลซ่อมแซมบำรุงรักษาทรัพย์สินที่เช่าซื้อด้วยค่าใช้จ่ายของ${party2Role}เองตามสมควร เพื่อให้ทรัพย์สินอยู่ในสภาพเรียบร้อยใช้การได้ดีตลอดอายุสัญญา`
    : isEquipRental || isSoftRental
      ? `ตามประมวลกฎหมายแพ่งและพาณิชย์ มาตรา 546–550 ตลอดอายุสัญญา ${party1Role}ตกลงส่งมอบทรัพย์สินในสภาพอันซ่อมแซมดีแล้ว และดูแลรักษา ซ่อมแซม หรือจัดหาอุปกรณ์ทดแทนให้สามารถใช้งานได้ตามปกติในกรณีเกิดความชำรุดบกพร่องจากการใช้งานปกติ โดยไม่คิดค่าใช้จ่ายเพิ่มเติม ทั้งนี้ไม่รวมถึงความเสียหายอันเกิดจากความประมาทเลินเล่ออย่างร้ายแรงของ${party2Role} ภัยธรรมชาติ หรือการดัดแปลงแก้ไขโดยไม่ได้รับความยินยอมเป็นหนังสือจาก${party1Role}`
      : isService
        ? `ตามประมวลกฎหมายแพ่งและพาณิชย์ มาตรา 595–600 ${party1Role}รับประกันความชำรุดบกพร่องของผลงานและอุปกรณ์ตามมาตรฐานผู้ผลิตและตามระยะเวลาที่ตกลงกัน หากเกิดความชำรุดบกพร่องจากการใช้งานปกติภายในระยะเวลารับประกัน ${party1Role}จะดำเนินการแก้ไข ซ่อมแซม หรือเปลี่ยนให้ใหม่โดยไม่คิดค่าใช้จ่าย`
        : `ตามประมวลกฎหมายแพ่งและพาณิชย์ มาตรา 472–474 ${party1Role}รับผิดเพื่อความชำรุดบกพร่องของสินค้าอันเป็นเหตุให้เสื่อมราคาหรือเสื่อมความเหมาะสมแก่ประโยชน์อันมุ่งหมายตามปกติหรือตามสัญญา ภายในระยะเวลารับประกันที่กำหนด โดย${party1Role}จะซ่อมแซมหรือเปลี่ยนสินค้าให้ใหม่โดยไม่คิดค่าใช้จ่าย`;

  const clause5 = isHirePurchase
    ? `${party1Role}เป็นเจ้าของกรรมสิทธิ์ในทรัพย์สินที่เช่าซื้อโดยชอบ และกรรมสิทธิ์จะตกเป็นของ${party2Role}ทันทีเมื่อ${party2Role}ชำระค่าเช่าซื้อครบถ้วนตามสัญญานี้ ระหว่างที่ยังชำระไม่ครบถ้วน ${party2Role}ต้องใช้ทรัพย์สินเยี่ยงวิญญูชนพึงสงวนทรัพย์สินของตนเอง ห้ามนำไปให้เช่าช่วง จำหน่าย จ่าย โอน หรือก่อภาระผูกพันใดๆ เว้นแต่ได้รับความยินยอมเป็นหนังสือจาก${party1Role}\nกรณีทรัพย์สินที่เช่าซื้อเสียหายหรือสูญหาย ไม่ว่าเกิดจากเหตุใดหรืออยู่ในความครอบครองของบุคคลใด ${party2Role}ยังคงต้องรับผิดชำระเงินคงค้างตามสัญญานี้ และหากถูกนำไปใช้ในลักษณะผิดกฎหมายจนถูกยึด อายัด ริบ หรือตกเป็นของรัฐ ${party1Role}มีสิทธิบอกเลิกสัญญาได้ทันทีโดย${party2Role}ยังคงต้องรับผิดตามจำนวนคงค้างชำระ`
    : isEquipRental || isSoftRental
      ? `กรรมสิทธิ์และทรัพย์สินทางปัญญาในอุปกรณ์/ซอฟต์แวร์ทั้งหมดยังคงเป็นของ${party1Role}ตลอดอายุสัญญา ตามประมวลกฎหมายแพ่งและพาณิชย์ มาตรา 552–554 และมาตรา 561–562 ${party2Role}มีหน้าที่สงวนรักษาทรัพย์สินที่เช่าเสมือนวิญญูชนพึงสงวนทรัพย์สินของตนเอง ห้ามนำไปจำหน่าย จ่าย โอน ให้เช่าช่วง (มาตรา 544) ทำซ้ำ ดัดแปลง หรือก่อภาระผูกพันใดๆ เว้นแต่ได้รับความยินยอมเป็นหนังสือจาก${party1Role} และต้องส่งคืนอุปกรณ์ในสภาพใช้งานได้ปกติเมื่อสิ้นสุดสัญญา\nกรณีทรัพย์สินที่เช่าเสียหายหรือสูญหาย ไม่ว่าเกิดจากเหตุใดหรืออยู่ในความครอบครองของบุคคลใด ${party2Role}ยังคงต้องรับผิดต่อ${party1Role}ตามจำนวนคงค้างชำระ และหากถูกนำไปใช้ผิดกฎหมายจนถูกยึด อายัด ริบ หรือตกเป็นของรัฐ ${party1Role}มีสิทธิบอกเลิกสัญญาได้ทันที${isSoftRental ? ' ทั้งนี้คู่สัญญาทั้งสองฝ่ายตกลงคุ้มครองข้อมูลส่วนบุคคลตาม พ.ร.บ. คุ้มครองข้อมูลส่วนบุคคล พ.ศ. 2562 (PDPA) อย่างเคร่งครัด' : ''}`
      : `ตามประมวลกฎหมายแพ่งและพาณิชย์ มาตรา 458 และมาตรา 602 กรรมสิทธิ์และความเสี่ยงภัยในสินค้า/ผลงานจะโอนไปยัง${party2Role}เมื่อได้ส่งมอบและ${party2Role}หรือผู้แทนได้ตรวจรับถูกต้องครบถ้วนตามเอกสารแนบท้ายแล้ว`;

  const clause6 = isHirePurchase
    ? `ตามประมวลกฎหมายแพ่งและพาณิชย์ มาตรา 204, 224, 387–388 และมาตรา 574 ${party1Role}มีสิทธิบอกเลิกสัญญาได้ทันทีเมื่อเกิดกรณีหนึ่งกรณีใดดังต่อไปนี้:\n1) ${party2Role}ผิดนัดไม่ชำระค่าเช่าซื้อ 2 งวดติดต่อกัน หรือไม่ปฏิบัติตามข้อสัญญาและไม่แก้ไขภายใน 15 วันนับแต่วันที่ได้รับหนังสือบอกกล่าวทวงถาม\n2) ${party2Role}มีหนี้สินล้นพ้นตัว ถูกศาลสั่งพิทักษ์ทรัพย์ ถูกเจ้าพนักงานยึดหรืออายัดทรัพย์ ถูกฟ้องล้มละลาย หรือร้องขอฟื้นฟูกิจการ`
    : `ตามประมวลกฎหมายแพ่งและพาณิชย์ มาตรา 204, 224 และ 387–388${isEquipRental || isSoftRental ? ' (และมาตรา 560, 566 สำหรับสัญญาเช่า)' : ''} หากคู่สัญญาฝ่ายใดฝ่ายหนึ่งผิดนัดชำระหนี้หรือปฏิบัติผิดสัญญาข้อหนึ่งข้อใด และไม่แก้ไขเยียวยาให้ถูกต้องภายใน 15 วัน นับแต่วันที่ได้รับหนังสือบอกกล่าวทวงถาม${isEquipRental || isSoftRental ? ' หรือผิดนัดไม่ชำระค่าเช่า 2 งวดติดต่อกัน หรือถูกพิทักษ์ทรัพย์ ยึด/อายัดทรัพย์ ฟื้นฟูกิจการ หรือล้มละลาย' : ''} คู่สัญญาฝ่ายที่ไม่ผิดสัญญามีสิทธิบอกเลิกสัญญา เรียกดอกเบี้ยผิดนัดในอัตราร้อยละ 5 ต่อปีตามมาตรา 224 และเรียกร้องค่าเสียหายที่เกิดขึ้นจริงได้ตามกฎหมาย`;

  const clause7 = isRentalOrHP
    ? `เมื่อ${party1Role}ใช้สิทธิบอกเลิกสัญญาโดยแจ้งเป็นหนังสือ หรือเมื่อสัญญานี้สิ้นสุดลงไม่ว่าด้วยเหตุใดก็ตาม (เว้นแต่กรณีชำระครบถ้วนตามสัญญาเช่าซื้อ):\n1) ${party2Role}ต้องส่งมอบทรัพย์สินคืนแก่${party1Role}ในสภาพเรียบร้อยใช้การได้ดีทันทีด้วยค่าใช้จ่ายของ${party2Role}เอง หากไม่ส่งมอบคืน ${party1Role}และ/หรือตัวแทนมีสิทธิเข้าไปในสถานที่ที่ทรัพย์สินตั้งอยู่เพื่อติดตาม ยึด และกลับเข้าครอบครองทรัพย์สินได้ทันที โดย${party2Role}เป็นผู้รับผิดชอบค่าใช้จ่ายในการติดตามยึดคืนทั้งหมด\n2) ระหว่างที่ยังไม่ส่งมอบคืน ${party2Role}ต้องชำระค่าขาดประโยชน์ตลอดระยะเวลาที่ค้างส่งมอบ และหากทรัพย์สินอยู่ในสภาพชำรุดทรุดโทรมจนมูลค่าลดลงต้องชดใช้ค่าเสียหายตามส่วน ทั้งนี้การสิ้นสุดสัญญาไม่มีผลลบล้างสิทธิเรียกร้องในหนี้ค้างชำระเดิมที่มีอยู่ก่อนวันเลิกสัญญา`
    : `1) หาก${party1Role}ส่งมอบงาน/สินค้าล่าช้ากว่ากำหนดโดยมิใช่ความผิดของ${party2Role} คู่สัญญาตกลงให้พิจารณาค่าปรับหรือค่าเสียหายตามจริงตามประมวลกฎหมายแพ่งและพาณิชย์\n2) การสิ้นสุดหรือบอกเลิกสัญญาไม่กระทบต่อสิทธิเรียกร้องในหนี้ค้างชำระหรือค่าเสียหายที่มีอยู่ก่อนวันเลิกสัญญา`;

  const clause8 = `1) อากรแสตมป์: คู่สัญญาตกลงให้ปิดอากรแสตมป์บริบูรณ์ตามลักษณะแห่งตราสารในบัญชีอัตราอากรแสตมป์แห่งประมวลรัษฎากร (มาตรา 103–129)\n2) ธุรกรรมและลายมือชื่ออิเล็กทรอนิกส์: คู่สัญญายอมรับผลผูกพันทางกฎหมายของสัญญาและลายมือชื่ออิเล็กทรอนิกส์ตามพระราชบัญญัติว่าด้วยธุรกรรมทางอิเล็กทรอนิกส์ พ.ศ. 2544 และที่แก้ไขเพิ่มเติม มาตรา 9 และมาตรา 26\n3) กฎหมายที่ใช้บังคับ: สัญญานี้ให้อยู่ภายใต้บังคับและการตีความตามกฎหมายแห่งราชอาณาจักรไทย และให้ศาลที่มีเขตอำนาจในราชอาณาจักรไทยเป็นศาลผู้พิจารณาพิพากษาข้อพิพาท`;

  const extraTerms = [d.terms_text, d.notes].filter(Boolean).join('\n');
  const clause9 = `${extraTerms ? `${extraTerms}\n` : ''}1) หากข้อสัญญาใดเป็นโมฆะหรือไม่สมบูรณ์ ให้ถือว่าข้อสัญญาส่วนอื่นแยกออกจากส่วนที่เป็นโมฆะหรือไม่สมบูรณ์นั้นและยังคงมีผลใช้บังคับได้ต่อไป\n2) ข้อกำหนดในสัญญานี้ทุกข้อถือเป็นสาระสำคัญ และหากมีการติดต่อเป็นหนังสือโดยส่งทางไปรษณีย์ลงทะเบียนตอบรับตามที่อยู่ที่ระบุไว้ในสัญญานี้ ให้ถือว่าอีกฝ่ายหนึ่งได้รับและทราบโดยชอบแล้ว\nสัญญานี้ทำขึ้นเป็นสองฉบับมีข้อความถูกต้องตรงกัน คู่สัญญาทั้งสองฝ่ายได้อ่านและเข้าใจข้อความโดยตลอดแล้ว จึงลงลายมือชื่อพร้อมประทับตราสำคัญ (ถ้ามี) ไว้เป็นหลักฐานต่อหน้าพยาน และต่างยึดถือไว้ฝ่ายละหนึ่งฉบับ`;

  return {
    contractMode,
    contractTitle,
    contractNo: d.contract_no || d.doc_number || '',
    contractDate: d.doc_date ? formatThaiDate(d.doc_date) : '',
    place: settings?.company_address_province ? `จังหวัด${settings.company_address_province}` : 'จังหวัดอุดรธานี',
    party1Role,
    party2Role,
    party1Name: orgName,
    party1TaxId: orgTaxId,
    party1Address: companyAddress || '-',
    party1Signer: d.approver_name || 'นายศิระวิทย์ อัครปรีดี',
    party1Position: d.approver_position || 'หุ้นส่วนผู้จัดการ',
    party2Name: d.customer_name || '-',
    party2TaxId: d.customer_tax_id || '-',
    party2Address: d.customer_address || '-',
    party2Signer: d.customer_contact || 'ผู้มีอำนาจลงนาม',
    party2Position: 'ผู้มีอำนาจลงนาม',
    party2Signer2: '',
    party2Position2: '',
    witness1Name: '',
    witness1Position: '',
    witness2Name: '',
    witness2Position: '',
    clause1,
    clause2: periodStr,
    clause3: payClause,
    clause4,
    clause5,
    clause6,
    clause7,
    clause8,
    clause9
  };
}

export default function SaleContractDraftModal({ doc, onClose }) {
  const [detail, setDetail] = useState(doc);
  const [settings, setSettings] = useState({});
  const [form, setForm] = useState(null);
  const [includeItems, setIncludeItems] = useState(true);
  const [includeSchedules, setIncludeSchedules] = useState(true);
  const [includeStamp, setIncludeStamp] = useState(true);
  const [includeDeliveryConfirm, setIncludeDeliveryConfirm] = useState(true);
  const [includePrincipalAnnex, setIncludePrincipalAnnex] = useState(false);
  const [principalRatio, setPrincipalRatio] = useState('89.29981');
  const [itemSerials, setItemSerials] = useState({});

  useEffect(() => {
    let active = true;
    Promise.all([
      fetchSaleSettings().catch(() => ({})),
      doc?.id && (!Array.isArray(doc.items) || doc.approver_signature === undefined)
        ? apiRequest(`/api/sale/documents/${doc.id}`).then((r) => r?.data || doc).catch(() => doc)
        : Promise.resolve(doc)
    ]).then(([s, d]) => {
      if (!active) return;
      setSettings(s || {});
      setDetail(d);
      const addr = buildPartnerFullAddress(
        {
          address: s?.company_address,
          address_line: s?.company_address_line,
          address_no: s?.company_address_no,
          address_building: s?.company_address_building,
          address_moo: s?.company_address_moo,
          address_soi: s?.company_address_soi,
          address_road: s?.company_address_road,
          address_subdistrict: s?.company_address_subdistrict,
          address_district: s?.company_address_district,
          province: s?.company_address_province || s?.company_province,
          postal_code: s?.company_address_postal_code || s?.company_postal_code
        },
        false
      );
      setForm(buildDefaultContractData(d, s || {}, addr));
      const initSerials = {};
      (d?.items || []).forEach((it, idx) => {
        if (it.serial_numbers) initSerials[idx] = String(it.serial_numbers);
      });
      setItemSerials(initSerials);
    });
    return () => {
      active = false;
    };
  }, [doc]);

  function getCompanyAddr() {
    return buildPartnerFullAddress(
      {
        address: settings?.company_address,
        address_line: settings?.company_address_line,
        address_no: settings?.company_address_no,
        address_building: settings?.company_address_building,
        address_moo: settings?.company_address_moo,
        address_soi: settings?.company_address_soi,
        address_road: settings?.company_address_road,
        address_subdistrict: settings?.company_address_subdistrict,
        address_district: settings?.company_address_district,
        province: settings?.company_address_province || settings?.company_province,
        postal_code: settings?.company_address_postal_code || settings?.company_postal_code
      },
      false
    );
  }

  function handleResetDefaults(modeOverride) {
    setForm(buildDefaultContractData(detail, settings, getCompanyAddr(), modeOverride || form?.contractMode));
  }

  function handleModeChange(newMode) {
    setForm(buildDefaultContractData(detail, settings, getCompanyAddr(), newMode));
  }

  function handlePrintContract() {
    if (!form) return;
    const items = detail?.items || [];
    const scheds = detail?.schedules || [];
    const isRentalAnnex =
      form.contractMode === 'rental' ||
      form.contractMode === 'software_rental' ||
      form.contractMode === 'hire_purchase' ||
      detail?.billing_mode === 'rental_equipment' ||
      detail?.billing_mode === 'rental_software';
    const clauses = [
      { title: 'ข้อ 1. วัตถุประสงค์และขอบเขตของสัญญา', body: form.clause1 },
      { title: 'ข้อ 2. ระยะเวลาสัญญาและการส่งมอบ', body: form.clause2 },
      { title: 'ข้อ 3. ค่าตอบแทนและเงื่อนไขการชำระเงิน', body: form.clause3 },
      { title: 'ข้อ 4. การบำรุงรักษาและการรับประกัน', body: form.clause4 },
      { title: 'ข้อ 5. กรรมสิทธิ์ การใช้ทรัพย์สิน และความรับผิดชอบ', body: form.clause5 },
      { title: 'ข้อ 6. การผิดสัญญา การผิดนัด และเหตุแห่งการบอกเลิกสัญญา', body: form.clause6 },
      { title: 'ข้อ 7. ผลของการบอกเลิกสัญญา', body: form.clause7 },
      { title: 'ข้อ 8. ภาษีอากร ธุรกรรมอิเล็กทรอนิกส์ และกฎหมายที่ใช้บังคับ', body: form.clause8 },
      { title: 'ข้อ 9. ข้อตกลงเพิ่มเติม ความสมบูรณ์ของสัญญา และการส่งคำบอกกล่าว', body: form.clause9 }
    ];

    // Estimate millimeter height of text blocks for A4 portrait (180mm printable width, Sarabun 12.5px, line-height 1.56)
    const CHARS_PER_LINE = 112;
    const LINE_MM = 5.1;
    const renderClauseBody = (txt) =>
      String(txt || '')
        .split(/\r?\n/)
        .map((ln) => ln.trim())
        .filter(Boolean)
        .map((ln) => (/^\d+\)/.test(ln) ? `<p class="clause-sub">${esc(ln)}</p>` : `<p class="clause-p">${esc(ln)}</p>`))
        .join('');
    const estTextMm = (txt) => {
      const paragraphs = String(txt || '').split(/\r?\n/);
      let lines = 0;
      for (const p of paragraphs) {
        lines += Math.max(1, Math.ceil((p.trim().length + 4) / CHARS_PER_LINE));
      }
      return lines * LINE_MM;
    };

    const introHtml = `
      <div class="intro">
        สัญญาฉบับนี้ทำขึ้น ณ ${esc(form.place)} เมื่อวันที่ ${esc(form.contractDate)} ระหว่าง
        <strong>${esc(form.party1Name)}</strong>${form.party1TaxId && form.party1TaxId !== '-' ? ` (เลขประจำตัวผู้เสียภาษี ${esc(form.party1TaxId)})` : ''}
        สำนักงานตั้งอยู่เลขที่ ${esc(form.party1Address)} โดย <strong>${esc(form.party1Signer)}</strong> ตำแหน่ง ${esc(form.party1Position)} ผู้มีอำนาจลงนามผูกพันนิติบุคคล ซึ่งต่อไปในสัญญานี้เรียกว่า <strong>"${esc(form.party1Role)}"</strong> ฝ่ายหนึ่ง กับ
        <strong>${esc(form.party2Name)}</strong>${form.party2TaxId && form.party2TaxId !== '-' ? ` (เลขประจำตัวผู้เสียภาษี ${esc(form.party2TaxId)})` : ''}
        ตั้งอยู่เลขที่ ${esc(form.party2Address)} โดย <strong>${esc(form.party2Signer)}</strong> ตำแหน่ง ${esc(form.party2Position)} ซึ่งต่อไปในสัญญานี้เรียกว่า <strong>"${esc(form.party2Role)}"</strong> อีกฝ่ายหนึ่ง ทั้งสองฝ่ายตกลงทำสัญญากันไว้มีข้อความดังต่อไปนี้
      </div>`;

    const introPlainLen =
      80 +
      String(form.party1Name || '').length +
      String(form.party1Address || '').length +
      String(form.party1Signer || '').length +
      String(form.party2Name || '').length +
      String(form.party2Address || '').length;
    const introMm = Math.max(2, Math.ceil(introPlainLen / CHARS_PER_LINE)) * LINE_MM + 3;

    // A4 = 297mm, padding 22mm -> 275mm inner. Header ~18mm, full footer (2-party + 2-witness) ~44mm -> ~213mm body.
    const BODY_BUDGET_NORMAL = 185;

    const contractPages = [];
    let curBlocks = [
      `<div class="contract-header">
        <div class="contract-title">${esc(form.contractTitle)}</div>
        <div class="contract-meta">
          <span><strong>เลขที่สัญญา:</strong> ${esc(form.contractNo)}</span>
          <span><strong>ทำที่:</strong> ${esc(form.place)} • <strong>วันที่:</strong> ${esc(form.contractDate)}</span>
        </div>
      </div>`,
      introHtml
    ];
    let curMm = 14 + introMm;

    for (let i = 0; i < clauses.length; i += 1) {
      const c = clauses[i];
      const titleMm = 5.2;
      const bodyParagraphs = String(c.body || '').split(/\r?\n/);
      const fullClauseMm = titleMm + estTextMm(c.body) + 2.0;

      if (curMm + fullClauseMm <= BODY_BUDGET_NORMAL) {
        curBlocks.push(
          `<div class="clause"><div class="clause-title">${esc(c.title)}</div><div class="clause-body">${renderClauseBody(c.body)}</div></div>`
        );
        curMm += fullClauseMm;
        continue;
      }

      // Split clause across pages if needed (or push whole clause to next page if little room left)
      const remainingMm = BODY_BUDGET_NORMAL - curMm - titleMm;
      if (remainingMm >= 18 && bodyParagraphs.length === 1 && c.body.length > 120) {
        const fitChars = Math.max(60, Math.floor((remainingMm / LINE_MM) * CHARS_PER_LINE) - 14);
        let splitAt = c.body.lastIndexOf(' ', fitChars);
        if (splitAt < 40) splitAt = fitChars;
        const headText = c.body.slice(0, splitAt).trim();
        const tailText = c.body.slice(splitAt).trim();
        curBlocks.push(
          `<div class="clause"><div class="clause-title">${esc(c.title)}</div><div class="clause-body">${renderClauseBody(`${headText} .....`)}</div></div>`
        );
        contractPages.push({ blocks: curBlocks, continuedToNext: true, nextLabel: `${c.title} (ต่อ)`, continuedFromPrev: contractPages.length > 0 });
        curBlocks = [
          `<div class="clause"><div class="clause-title">${esc(c.title)} (ต่อ)</div><div class="clause-body">${renderClauseBody(tailText)}</div></div>`
        ];
        curMm = titleMm + estTextMm(tailText) + 2.0;
      } else {
        contractPages.push({ blocks: curBlocks, continuedToNext: true, nextLabel: c.title, continuedFromPrev: contractPages.length > 0 });
        curBlocks = [
          `<div class="clause"><div class="clause-title">${esc(c.title)}</div><div class="clause-body">${renderClauseBody(c.body)}</div></div>`
        ];
        curMm = fullClauseMm;
      }
    }

    contractPages.push({ blocks: curBlocks, continuedToNext: false, continuedFromPrev: contractPages.length > 0 });

    const allPages = contractPages.map((cp) => ({ kind: 'contract', ...cp }));

    // Annex A: Items (paginated)
    if (includeItems && items.length > 0) {
      const ITEM_BUDGET_MM = 135;
      const descWrapW = 54;
      let itemPageRows = [];
      let usedMm = 0;
      items.forEach((it, i) => {
        const descLines = it.description
          ? String(it.description)
              .split(/\r?\n/)
              .reduce((s, ln) => s + Math.max(1, Math.ceil(ln.trim().length / descWrapW)), 0)
          : 0;
        const rowMm = 8 + descLines * 4.1;
        if (itemPageRows.length > 0 && usedMm + rowMm > ITEM_BUDGET_MM) {
          allPages.push({ kind: 'annexA', rows: itemPageRows, isLastAnnexA: false });
          itemPageRows = [];
          usedMm = 0;
        }
        itemPageRows.push({ it, no: i + 1 });
        usedMm += rowMm;
      });
      if (itemPageRows.length > 0) {
        allPages.push({ kind: 'annexA', rows: itemPageRows, isLastAnnexA: true });
      }
    }

    // Annex B: Schedules (2-col when >= 16)
    if (includeSchedules && scheds.length > 0) {
      const useTwoCols = scheds.length >= 16;
      const perPage = useTwoCols ? 36 : 18;
      const schedChunks = [];
      for (let i = 0; i < scheds.length; i += perPage) {
        schedChunks.push({ rows: scheds.slice(i, i + perPage), offset: i, useTwoCols });
      }
      schedChunks.forEach((ch, idx) => {
        allPages.push({ kind: 'annexB', ...ch, isLastAnnexB: idx === schedChunks.length - 1 });
      });
    }

    // Annex C: Principal / Interest / VAT schedule (for private hire-purchase / rental customers)
    const r2 = (v) => Math.round((Number(v) + Number.EPSILON) * 100) / 100;
    let annexCTotals = null;
    if (includePrincipalAnnex) {
      const monthsN = Math.max(1, Number(detail?.contract_months || scheds.length || 1));
      const baseScheds =
        scheds.length > 0
          ? scheds
          : Array.from({ length: monthsN }, (_, i) => ({
              seq_no: i + 1,
              amount: r2(Number(detail?.grand_total || 0) / monthsN)
            }));
      const vatRate = Number(detail?.vat_rate ?? 7);
      const ratioPct = Number(principalRatio) > 0 ? Number(principalRatio) : 89.29981;
      const totalContract = r2(baseScheds.reduce((s, sc) => s + Number(sc.amount || 0), 0));
      let runningBal = totalContract;
      let sumPay = 0;
      let sumExVat = 0;
      let sumPrincipal = 0;
      let sumInterest = 0;
      let sumVat = 0;
      const cRows = baseScheds.map((sc, idx) => {
        const pay = r2(sc.amount || 0);
        const exVat = vatRate > 0 ? r2(pay - (pay * vatRate) / (100 + vatRate)) : pay;
        const principal = r2((exVat * ratioPct) / 100);
        const interest = r2(exVat - principal);
        const vat = r2(pay - exVat);
        runningBal = r2(Math.max(0, runningBal - pay));
        sumPay = r2(sumPay + pay);
        sumExVat = r2(sumExVat + exVat);
        sumPrincipal = r2(sumPrincipal + principal);
        sumInterest = r2(sumInterest + interest);
        sumVat = r2(sumVat + vat);
        return {
          seq: sc.seq_no || idx + 1,
          pay,
          exVat,
          principal,
          interest,
          vat,
          balance: runningBal
        };
      });
      annexCTotals = { sumPay, sumExVat, sumPrincipal, sumInterest, sumVat, count: cRows.length, totalContract, ratioPct };
      const useTwoColsC = cRows.length >= 16;
      const perPageC = useTwoColsC ? 36 : 18;
      const cChunks = [];
      for (let i = 0; i < cRows.length; i += perPageC) {
        cChunks.push({ rows: cRows.slice(i, i + perPageC), useTwoCols: useTwoColsC });
      }
      cChunks.forEach((ch, idx) => {
        allPages.push({ kind: 'annexC', ...ch, totals: annexCTotals, isLastAnnexC: idx === cChunks.length - 1 });
      });
    }

    const totalPages = allPages.length;

    const renderPageHeader = (pageNo) => `
      <div class="company-band">
        ${settings?.company_logo ? `<img class="company-logo" src="${esc(settings.company_logo)}" alt="Logo" />` : ''}
        <div style="flex:1;">
          <div class="company-name">${esc(form.party1Name)}</div>
          <div class="company-sub">${esc(form.party1Address)}</div>
          <div class="company-sub" style="display:flex;flex-wrap:wrap;column-gap:12px;">
            ${form.party1TaxId && form.party1TaxId !== '-' ? `<span>เลขประจำตัวผู้เสียภาษี: <strong>${esc(form.party1TaxId)}</strong></span>` : ''}
            ${settings?.company_phone ? `<span>โทร: ${esc(settings.company_phone)}</span>` : ''}
            ${settings?.company_email ? `<span>${esc(settings.company_email)}</span>` : ''}
          </div>
        </div>
        <div style="text-align:right;flex-shrink:0;">
          <div class="page-pill">หน้า ${pageNo}/${totalPages}</div>
          <div style="font-size:11px;color:#475569;margin-top:3px;">เลขที่: <strong class="mono">${esc(form.contractNo)}</strong></div>
        </div>
      </div>`;

    const hasParty2Signer2 = Boolean(String(form.party2Signer2 || '').trim());
    const renderWitnessBox = (nameVal, posVal) => {
      const nm = String(nameVal || '').trim();
      const ps = String(posVal || '').trim();
      return `
          <div>
            <div class="sign-space" style="height:20px;"></div>
            <div>ลงชื่อ ...................................................... พยาน</div>
            <div style="font-size:11px;color:#475569;">( ${nm ? `<strong>${esc(nm)}</strong>` : '......................................................'} )</div>
            ${ps ? `<div style="font-size:10.5px;color:#475569;">${esc(ps)}</div>` : ''}
          </div>`;
    };

    const renderPageFooter = (withWitness) => `
      <div class="sign-section">
        <div class="sign-row" style="${withWitness ? '' : 'margin-bottom:0;'}">
          <div>
            <div class="sign-space">
              ${includeStamp && settings?.company_stamp ? `<img class="stamp" src="${esc(settings.company_stamp)}" alt="Stamp" />` : ''}
              ${includeStamp && detail?.approver_signature ? `<img class="sig-img" src="${esc(detail.approver_signature)}" alt="Signature" />` : ''}
            </div>
            <div>ลงชื่อ ................................................ ${esc(form.party1Role)}</div>
            <div>( <strong>${esc(form.party1Signer)}</strong> )</div>
            <div style="font-size:11px;color:#475569;">${esc(form.party1Position)} • ${esc(form.party1Name)}</div>
          </div>
          <div>
            <div class="sign-space"></div>
            <div>ลงชื่อ ................................................ ${esc(form.party2Role)}</div>
            ${
              hasParty2Signer2
                ? `<div style="display:grid;grid-template-columns:1fr 1fr;gap:6px;margin-top:2px;">
                    <div>
                      <div>( <strong>${esc(form.party2Signer)}</strong> )</div>
                      <div style="font-size:10.5px;color:#475569;">${esc(form.party2Position)}</div>
                    </div>
                    <div>
                      <div>( <strong>${esc(form.party2Signer2)}</strong> )</div>
                      <div style="font-size:10.5px;color:#475569;">${esc(form.party2Position2 || 'ผู้มีอำนาจลงนาม')}</div>
                    </div>
                  </div>
                  <div style="font-size:10.5px;color:#475569;">${esc(form.party2Name)}</div>`
                : `<div>( <strong>${esc(form.party2Signer)}</strong> )</div>
                  <div style="font-size:11px;color:#475569;">${esc(form.party2Position)} • ${esc(form.party2Name)}</div>`
            }
          </div>
        </div>
        ${
          withWitness
            ? `
        <div class="sign-row" style="margin-bottom:0;margin-top:6px;">
          ${renderWitnessBox(form.witness1Name, form.witness1Position)}
          ${renderWitnessBox(form.witness2Name, form.witness2Position)}
        </div>`
            : ''
        }
      </div>`;

    const pagesHtml = allPages
      .map((pg, idx) => {
        const pageNo = idx + 1;
        let bodyHtml = '';
        if (pg.kind === 'contract') {
          bodyHtml = `
            ${pg.continuedFromPrev ? `<div class="cont-note">(ต่อจากหน้าที่ ${pageNo - 1})</div>` : ''}
            <div class="body-flow">${pg.blocks.join('')}</div>
            ${pg.continuedToNext ? `<div class="cont-next">${esc(pg.nextLabel || '.....')} / ต่อ หน้าที่ ${pageNo + 1}</div>` : ''}`;
        } else if (pg.kind === 'annexA') {
          bodyHtml = `
            <div class="annex-head">
              <div class="annex-title">เอกสารแนบท้ายสัญญา (ผนวก ก.) : รายการสินค้าและบริการ</div>
              <div class="annex-sub">อ้างอิงสัญญาเลขที่ ${esc(form.contractNo)} • ${esc(form.party2Name)}</div>
            </div>
            <div class="body-flow">
              <table class="tbl">
                <thead>
                  <tr>
                    <th class="tc" style="width:34px">ลำดับ</th>
                    <th class="tc">รายการ / รายละเอียด</th>
                    <th class="tc" style="width:46px">จำนวน</th>
                    <th class="tc" style="width:48px">หน่วย</th>
                    <th class="tc" style="width:88px">${isRentalAnnex ? 'ราคา/เดือน' : 'ราคา/หน่วย'}</th>
                    <th class="tc" style="width:92px">รวมเงิน</th>
                  </tr>
                </thead>
                <tbody>
                  ${pg.rows
                    .map(({ it, no }) => {
                      const rawSn = String(itemSerials[no - 1] || '').trim();
                      const snList = rawSn
                        ? rawSn
                            .split(/[\r\n,]+/)
                            .map((s) => s.trim())
                            .filter(Boolean)
                        : [];
                      return `
                    <tr>
                      <td class="tc">${no}</td>
                      <td>
                        <div style="font-weight:600">${it.sku ? `[${esc(it.sku)}] ` : ''}${esc(it.item_name)}</div>
                        ${it.description ? `<div style="font-size:10.5px;color:#475569;white-space:pre-wrap;">${esc(it.description)}</div>` : ''}
                        ${
                          snList.length > 0
                            ? `<div style="font-size:10px;color:#0f172a;margin-top:3px;"><strong>หมายเลขเครื่อง (S/N):</strong> ${snList.map((sn, sIdx) => `${sIdx + 1}. ${esc(sn)}`).join(' • ')}</div>`
                            : ''
                        }
                      </td>
                      <td class="tc num">${Number(it.qty || 0).toLocaleString('th-TH', { maximumFractionDigits: 2 })}</td>
                      <td class="tc">${esc(it.unit || 'หน่วย')}</td>
                      <td class="tr num">${formatCurrency(it.unit_price)}${isRentalAnnex && it.charge_type !== 'one_time' ? `<div style="font-size:9px;color:#64748b;">(${esc(it.period_count || detail?.contract_months || 1)} ด.)</div>` : ''}</td>
                      <td class="tr num fw">${formatCurrency(it.line_total)}</td>
                    </tr>`;
                    })
                    .join('')}
                </tbody>
                ${
                  pg.isLastAnnexA
                    ? `
                <tfoot>
                  <tr>
                    <td colspan="5" class="tr fw">มูลค่าก่อนภาษีมูลค่าเพิ่ม</td>
                    <td class="tr num fw">${formatCurrency(detail?.price_before_vat)}</td>
                  </tr>
                  <tr>
                    <td colspan="5" class="tr fw">ภาษีมูลค่าเพิ่ม (${Number(detail?.vat_rate || 0)}%)</td>
                    <td class="tr num fw">${formatCurrency(detail?.vat_amount)}</td>
                  </tr>
                  <tr style="background:#f1f5f9;">
                    <td colspan="5" class="tr fw">จำนวนเงินรวมทั้งสิ้น (${esc(numberToThaiBahtText(detail?.grand_total))})</td>
                    <td class="tr num fw">${formatCurrency(detail?.grand_total)}</td>
                  </tr>
                </tfoot>`
                    : `<tfoot><tr><td colspan="6" class="tr" style="color:#475569;font-style:italic;">..... / ต่อ ผนวก ก. หน้าที่ ${pageNo + 1}</td></tr></tfoot>`
                }
              </table>
              ${
                pg.isLastAnnexA && includeDeliveryConfirm
                  ? `<div style="margin-top:8px;padding:6px 10px;border:1px solid #cbd5e1;border-radius:6px;background:#f8fafc;font-size:11.5px;">
                      <strong>การส่งมอบและตรวจรับ:</strong> ${esc(form.party1Role)}ได้ส่งมอบ และ${esc(form.party2Role)}ได้รับมอบทรัพย์สิน/สินค้าตามรายการข้างต้นครบถ้วน เรียบร้อยใช้การได้ดีแล้ว
                    </div>`
                  : ''
              }
            </div>`;
        } else if (pg.kind === 'annexB') {
          const renderSchedTbl = (list, startNo) => `
            <table class="tbl" style="${pg.useTwoCols ? 'font-size:10.5px;' : ''}">
              <thead>
                <tr>
                  <th class="tc" style="width:${pg.useTwoCols ? '34px' : '48px'}">งวด</th>
                  <th>รายละเอียดงวดชำระ</th>
                  <th class="tc" style="width:${pg.useTwoCols ? '74px' : '105px'}">ครบกำหนด</th>
                  ${pg.useTwoCols ? '' : '<th class="tr" style="width:72px">สัดส่วน (%)</th>'}
                  <th class="tr" style="width:${pg.useTwoCols ? '78px' : '115px'}">ยอดเงิน</th>
                </tr>
              </thead>
              <tbody>
                ${list
                  .map(
                    (sc, sIdx) => `
                  <tr>
                    <td class="tc" style="${pg.useTwoCols ? 'padding:2px 3px;' : ''}">${esc(sc.seq_no || startNo + sIdx + 1)}</td>
                    <td style="${pg.useTwoCols ? 'padding:2px 4px;' : ''}">${esc(sc.title || '')}</td>
                    <td class="tc" style="${pg.useTwoCols ? 'padding:2px 3px;white-space:nowrap;' : ''}">${sc.due_date ? esc(formatThaiDate(sc.due_date)) : '-'}</td>
                    ${pg.useTwoCols ? '' : `<td class="tr num">${Number(sc.percent || 0).toFixed(2)}%</td>`}
                    <td class="tr num fw" style="${pg.useTwoCols ? 'padding:2px 4px;' : ''}">${formatCurrency(sc.amount || 0)}</td>
                  </tr>`
                  )
                  .join('')}
              </tbody>
            </table>`;

          let schedBody = '';
          if (pg.useTwoCols) {
            const half = Math.ceil(pg.rows.length / 2);
            schedBody = `
              <div style="display:grid;grid-template-columns:1fr 1fr;gap:8px;align-items:start;">
                ${renderSchedTbl(pg.rows.slice(0, half), pg.offset)}
                ${renderSchedTbl(pg.rows.slice(half), pg.offset + half)}
              </div>`;
          } else {
            schedBody = renderSchedTbl(pg.rows, pg.offset);
          }

          bodyHtml = `
            <div class="annex-head">
              <div class="annex-title">เอกสารแนบท้ายสัญญา (ผนวก ข.) : ตารางกำหนดการชำระเงิน (${scheds.length} งวด)</div>
              <div class="annex-sub">อ้างอิงสัญญาเลขที่ ${esc(form.contractNo)} • ${esc(form.party2Name)}</div>
            </div>
            <div class="body-flow">
              ${schedBody}
              ${!pg.isLastAnnexB ? `<div class="cont-next">..... / ต่อ ผนวก ข. หน้าที่ ${pageNo + 1}</div>` : ''}
            </div>`;
        } else if (pg.kind === 'annexC') {
          const ct = pg.totals;
          const twoC = pg.useTwoCols;
          const cellPad = twoC ? 'padding:1.5px 2.5px;' : 'padding:2.5px 5px;';
          const renderAnnexCTbl = (list) => `
            <table class="tbl" style="${twoC ? 'font-size:8.6px;line-height:1.25;' : 'font-size:10.5px;'}">
              <thead>
                <tr>
                  <th class="tc" style="${twoC ? 'padding:2px 2px;width:24px;' : 'width:46px;'}">งวด</th>
                  <th class="tc" style="${twoC ? 'padding:2px 2px;' : 'width:94px;'}">${twoC ? 'ชำระ/ด.' : 'ยอดชำระ/เดือน'}</th>
                  <th class="tc" style="${twoC ? 'padding:2px 2px;' : 'width:98px;'}">${twoC ? 'ไม่รวมVAT' : 'เงินงวด (ไม่รวม VAT)'}</th>
                  <th class="tc" style="${twoC ? 'padding:2px 2px;' : 'width:88px;'}">เงินต้น</th>
                  <th class="tc" style="${twoC ? 'padding:2px 2px;' : 'width:84px;'}">ดอกเบี้ย</th>
                  <th class="tc" style="${twoC ? 'padding:2px 2px;' : 'width:76px;'}">${twoC ? 'VAT' : 'ภาษี (VAT)'}</th>
                  <th class="tc" style="${twoC ? 'padding:2px 2px;' : 'width:98px;'}">${twoC ? 'คงเหลือ' : 'ยอดเงินคงเหลือ'}</th>
                </tr>
              </thead>
              <tbody>
                ${list
                  .map(
                    (r) => `
                  <tr>
                    <td class="tc" style="${cellPad}">${r.seq}</td>
                    <td class="tr num" style="${cellPad}">${formatCurrency(r.pay)}</td>
                    <td class="tr num" style="${cellPad}">${formatCurrency(r.exVat)}</td>
                    <td class="tr num" style="${cellPad}">${formatCurrency(r.principal)}</td>
                    <td class="tr num" style="${cellPad}">${formatCurrency(r.interest)}</td>
                    <td class="tr num" style="${cellPad}">${formatCurrency(r.vat)}</td>
                    <td class="tr num fw" style="${cellPad}">${r.balance === 0 ? '-' : formatCurrency(r.balance)}</td>
                  </tr>`
                  )
                  .join('')}
              </tbody>
            </table>`;

          let annexCBody = '';
          if (twoC) {
            const half = Math.ceil(pg.rows.length / 2);
            annexCBody = `
              <div style="display:grid;grid-template-columns:1fr 1fr;gap:6px;align-items:start;">
                ${renderAnnexCTbl(pg.rows.slice(0, half))}
                ${renderAnnexCTbl(pg.rows.slice(half))}
              </div>`;
          } else {
            annexCBody = renderAnnexCTbl(pg.rows);
          }

          bodyHtml = `
            <div class="annex-head">
              <div class="annex-title">เอกสารแนบท้ายสัญญา (ผนวก ค.) : ตารางการคำนวณค่างวด เงินต้น ดอกเบี้ย และภาษีมูลค่าเพิ่ม (${ct.count} งวด)</div>
              <div class="annex-sub">อ้างอิงสัญญาเลขที่ ${esc(form.contractNo)} • ${esc(form.party2Name)} • มูลค่ารวม ${formatCurrency(ct.totalContract)} บาท (สัดส่วนเงินต้น ${ct.ratioPct.toFixed(5)}%)</div>
            </div>
            <div class="body-flow">
              ${annexCBody}
              ${
                pg.isLastAnnexC
                  ? `<div style="margin-top:6px;padding:4px 8px;border:1px solid #94a3b8;border-radius:4px;background:#f1f5f9;font-size:10.5px;display:flex;flex-wrap:wrap;justify-content:space-between;gap:8px;">
                      <span><strong>รวมทั้งหมด (${ct.count} งวด):</strong> ฿${formatCurrency(ct.sumPay)}</span>
                      <span><strong>ไม่รวม VAT:</strong> ฿${formatCurrency(ct.sumExVat)}</span>
                      <span><strong>เงินต้นรวม:</strong> ฿${formatCurrency(ct.sumPrincipal)}</span>
                      <span><strong>ดอกเบี้ยรวม:</strong> ฿${formatCurrency(ct.sumInterest)}</span>
                      <span><strong>VAT รวม:</strong> ฿${formatCurrency(ct.sumVat)}</span>
                    </div>`
                  : `<div class="cont-next">..... / ต่อ ผนวก ค. หน้าที่ ${pageNo + 1}</div>`
              }
            </div>`;
        }

        return `
      <div class="sheet">
        ${renderPageHeader(pageNo)}
        <div class="sheet-body">${bodyHtml}</div>
        ${renderPageFooter(true)}
      </div>`;
      })
      .join('');

    const html = `<!DOCTYPE html>
<html lang="th">
<head>
  <meta charset="UTF-8" />
  <title>${esc(form.contractTitle)} - ${esc(form.contractNo)}</title>
  <link rel="stylesheet" href="/fonts/fonts.css" />
  <style>
    @page { size: A4 portrait; margin: 0; }
    * { box-sizing: border-box; }
    body { margin: 0; font-family: 'Sarabun', 'Noto Sans Thai', sans-serif; color: #0f172a; font-size: 12.5px; line-height: 1.56; background: #fff; }
    .sheet { position: relative; height: 297mm; padding: 24mm 15mm 11mm; display: flex; flex-direction: column; overflow: hidden; page-break-after: always; }
    .sheet:last-child { page-break-after: auto; }
    .sheet-body { flex: 1; min-height: 0; display: flex; flex-direction: column; overflow: hidden; padding-top: 3px; }
    .body-flow { flex: 1; min-height: 0; }
    .company-band { display: flex; align-items: flex-start; gap: 12px; padding-bottom: 6px; margin-bottom: 8px; border-bottom: 2px solid #0f172a; flex-shrink: 0; }
    .company-logo { max-height: 44px; max-width: 84px; object-fit: contain; }
    .company-name { font-size: 15px; font-weight: 700; color: #0f172a; line-height: 1.35; margin-bottom: 2px; }
    .company-sub { font-size: 11px; color: #334155; line-height: 1.48; }
    .page-pill { display: inline-block; font-size: 10.5px; font-weight: 700; padding: 2px 8px; border: 1px solid #0284c7; color: #0284c7; border-radius: 4px; }
    .contract-header { text-align: center; margin-bottom: 7px; border-bottom: 1px solid #cbd5e1; padding-bottom: 5px; }
    .contract-title { font-size: 16.5px; font-weight: 700; line-height: 1.5; padding-top: 2px; margin-bottom: 2px; }
    .contract-meta { font-size: 11.5px; color: #334155; display: flex; justify-content: space-between; margin-top: 3px; }
    .intro { text-indent: 24px; margin-bottom: 6px; text-align: justify; }
    .clause { margin-bottom: 5.5px; text-align: justify; }
    .clause-title { font-weight: 700; margin-bottom: 1.5px; }
    .clause-body { margin: 0; }
    .clause-p { text-indent: 24px; margin: 0 0 2px; }
    .clause-sub { padding-left: 24px; margin: 0 0 2px; }
    .cont-note { font-size: 11px; color: #64748b; font-style: italic; margin-bottom: 4px; }
    .cont-next { text-align: right; font-size: 11.5px; font-weight: 600; color: #475569; margin-top: 4px; }
    .sign-section { margin-top: 8px; padding-top: 4px; flex-shrink: 0; font-size: 12px; }
    .sign-row { display: grid; grid-template-columns: 1fr 1fr; gap: 22px; text-align: center; }
    .sign-space { height: 48px; display: flex; align-items: flex-end; justify-content: center; gap: 8px; padding-bottom: 2px; }
    .stamp { max-height: 46px; max-width: 86px; object-fit: contain; opacity: 0.88; }
    .sig-img { max-height: 42px; max-width: 130px; object-fit: contain; }
    .annex-head { border-bottom: 1.5px solid #0f172a; padding-bottom: 4px; margin-bottom: 8px; flex-shrink: 0; }
    .annex-title { font-size: 14.5px; font-weight: 700; line-height: 1.48; padding-top: 2px; }
    .annex-sub { font-size: 11.5px; color: #475569; }
    .tbl { width: 100%; border-collapse: collapse; font-size: 11.5px; }
    .tbl th { background: #f1f5f9; border: 1px solid #94a3b8; padding: 4px 6px; }
    .tbl td { border: 1px solid #cbd5e1; padding: 3.5px 6px; vertical-align: top; }
    .tc { text-align: center; } .tr { text-align: right; } .fw { font-weight: 700; }
    .num { font-variant-numeric: tabular-nums; white-space: nowrap; }
    .mono { font-family: ui-monospace, monospace; }
  </style>
</head>
<body>
  ${pagesHtml}
  <script>window.onload = function () { setTimeout(function () { window.print(); }, 250); };</script>
</body>
</html>`;

    const w = window.open('', '_blank', 'width=920,height=1000');
    if (!w) return;
    w.document.open();
    w.document.write(html);
    w.document.close();
  }

  const [dirty, setDirty] = useState(false);
  const { requestClose, confirmProps } = useUnsavedGuard({
    dirty,
    onClose,
    enableCtrlS: false
  });

  return (
    <div
      className="modal-backdrop-hd z-[70]"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) requestClose();
      }}
    >
      <div className="bg-white rounded-3xl shadow-2xl border border-slate-200 modal-panel-hd-lg animate-modal-in">
        <div className="modal-header-hd">
          <div>
            <h3 className="text-base font-bold text-slate-900 flex items-center gap-2">
              <FileSignature className="w-4 h-4 text-indigo-600" />
              ร่างสัญญาเช่า / สัญญาจ้าง (A4): {detail?.doc_number}
            </h3>
            <p className="text-[11px] text-slate-500">
              แก้ไขข้อความข้อสัญญาและข้อมูลผู้ลงนามได้อิสระก่อนสั่งพิมพ์ PDF พร้อมเอกสารแนบท้าย (ผนวก ก. / ผนวก ข.)
            </p>
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => handleResetDefaults()}
              className="inline-flex items-center gap-1 px-3 py-1.5 rounded-xl border border-slate-200 bg-white text-xs font-semibold text-slate-700 hover:bg-slate-50 cursor-pointer"
            >
              <RotateCcw className="w-3.5 h-3.5" /> รีเซ็ตข้อความมาตรฐาน
            </button>
            <button
              type="button"
              onClick={handlePrintContract}
              disabled={!form}
              className="inline-flex items-center gap-1.5 px-4 py-1.5 rounded-xl bg-indigo-600 text-white text-xs font-semibold hover:bg-indigo-700 cursor-pointer"
            >
              <Printer className="w-3.5 h-3.5" /> พิมพ์ / บันทึก PDF (A4)
            </button>
            <button
              type="button"
              onClick={requestClose}
              className="p-1.5 rounded-xl text-slate-400 hover:text-slate-700 cursor-pointer"
            >
              <X className="w-5 h-5" />
            </button>
          </div>
        </div>

        {!form ? (
          <div className="p-8 text-center text-xs text-slate-400">กำลังเตรียมข้อมูลร่างสัญญา...</div>
        ) : (
          <div onChangeCapture={(e) => { if (shouldMarkDirty(e)) setDirty(true); }} className="flex-1 min-h-0 flex flex-col p-3 gap-2.5 overflow-y-auto lg:overflow-hidden text-xs">
            <div className="shrink-0 grid grid-cols-1 sm:grid-cols-4 gap-2 p-2.5 rounded-xl bg-slate-50 border border-slate-200">
              <div>
                <label className="block text-[11px] font-medium text-slate-600 mb-1">ประเภทสัญญา</label>
                <select
                  value={form.contractMode}
                  onChange={(e) => handleModeChange(e.target.value)}
                  className="w-full px-3 py-1.5 rounded-xl border border-slate-300 bg-white font-semibold text-indigo-700"
                >
                  <option value="rental">สัญญาเช่าอุปกรณ์ (ม.537)</option>
                  <option value="hire_purchase">สัญญาเช่าซื้อ (ม.572–574)</option>
                  <option value="software_rental">สัญญาเช่า/สิทธิซอฟต์แวร์</option>
                  <option value="service">สัญญาจ้างทำของ/บริการ (ม.587)</option>
                  <option value="sale">สัญญาซื้อขายสินค้า (ม.453)</option>
                </select>
              </div>
              <div>
                <label className="block text-[11px] font-medium text-slate-600 mb-1">ชื่อสัญญา</label>
                <input
                  type="text"
                  value={form.contractTitle}
                  onChange={(e) => setForm({ ...form, contractTitle: e.target.value })}
                  className="w-full px-3 py-1.5 rounded-xl border border-slate-300 bg-white font-semibold"
                />
              </div>
              <div>
                <label className="block text-[11px] font-medium text-slate-600 mb-1">เลขที่สัญญา</label>
                <input
                  type="text"
                  value={form.contractNo}
                  onChange={(e) => setForm({ ...form, contractNo: e.target.value })}
                  className="w-full px-3 py-1.5 rounded-xl border border-slate-300 bg-white font-mono"
                />
              </div>
              <div>
                <label className="block text-[11px] font-medium text-slate-600 mb-1">วันที่ / สถานที่ทำสัญญา</label>
                <div className="flex gap-1.5">
                  <input
                    type="text"
                    value={form.contractDate}
                    onChange={(e) => setForm({ ...form, contractDate: e.target.value })}
                    className="w-1/2 px-2 py-1.5 rounded-xl border border-slate-300 bg-white"
                  />
                  <input
                    type="text"
                    value={form.place}
                    onChange={(e) => setForm({ ...form, place: e.target.value })}
                    className="w-1/2 px-2 py-1.5 rounded-xl border border-slate-300 bg-white"
                  />
                </div>
              </div>
              <div>
                <label className="block text-[11px] font-medium text-slate-600 mb-1">ผู้ลงนามฝ่าย{form.party1Role}</label>
                <input
                  type="text"
                  value={form.party1Signer}
                  onChange={(e) => setForm({ ...form, party1Signer: e.target.value })}
                  className="w-full px-3 py-1.5 rounded-xl border border-slate-300 bg-white"
                />
              </div>
              <div>
                <label className="block text-[11px] font-medium text-slate-600 mb-1">ตำแหน่งฝ่าย{form.party1Role}</label>
                <input
                  type="text"
                  value={form.party1Position}
                  onChange={(e) => setForm({ ...form, party1Position: e.target.value })}
                  className="w-full px-3 py-1.5 rounded-xl border border-slate-300 bg-white"
                />
              </div>
              <div>
                <label className="block text-[11px] font-medium text-slate-600 mb-1">ผู้ลงนามฝ่าย{form.party2Role} (คนที่ 1)</label>
                <input
                  type="text"
                  value={form.party2Signer}
                  onChange={(e) => setForm({ ...form, party2Signer: e.target.value })}
                  className="w-full px-3 py-1.5 rounded-xl border border-slate-300 bg-white"
                />
              </div>
              <div>
                <label className="block text-[11px] font-medium text-slate-600 mb-1">ตำแหน่งฝ่าย{form.party2Role} (คนที่ 1)</label>
                <input
                  type="text"
                  value={form.party2Position}
                  onChange={(e) => setForm({ ...form, party2Position: e.target.value })}
                  className="w-full px-3 py-1.5 rounded-xl border border-slate-300 bg-white"
                />
              </div>
              <div>
                <label className="block text-[11px] font-medium text-slate-600 mb-1">ผู้ลงนามฝ่าย{form.party2Role} คนที่ 2 (ถ้ามี)</label>
                <input
                  type="text"
                  placeholder="เว้นว่างถ้าลงนามคนเดียว"
                  value={form.party2Signer2}
                  onChange={(e) => setForm({ ...form, party2Signer2: e.target.value })}
                  className="w-full px-3 py-1.5 rounded-xl border border-slate-300 bg-white"
                />
              </div>
              <div>
                <label className="block text-[11px] font-medium text-slate-600 mb-1">ตำแหน่งคนที่ 2</label>
                <input
                  type="text"
                  placeholder="เช่น ประธานเจ้าหน้าที่ฝ่ายปฏิบัติการ"
                  value={form.party2Position2}
                  onChange={(e) => setForm({ ...form, party2Position2: e.target.value })}
                  className="w-full px-3 py-1.5 rounded-xl border border-slate-300 bg-white"
                />
              </div>
              <div>
                <label className="block text-[11px] font-medium text-slate-600 mb-1">พยานคนที่ 1 (ชื่อ / ตำแหน่ง)</label>
                <div className="flex gap-1.5">
                  <input
                    type="text"
                    placeholder="ชื่อพยาน 1"
                    value={form.witness1Name}
                    onChange={(e) => setForm({ ...form, witness1Name: e.target.value })}
                    className="w-1/2 px-2 py-1.5 rounded-xl border border-slate-300 bg-white"
                  />
                  <input
                    type="text"
                    placeholder="ตำแหน่ง"
                    value={form.witness1Position}
                    onChange={(e) => setForm({ ...form, witness1Position: e.target.value })}
                    className="w-1/2 px-2 py-1.5 rounded-xl border border-slate-300 bg-white"
                  />
                </div>
              </div>
              <div>
                <label className="block text-[11px] font-medium text-slate-600 mb-1">พยานคนที่ 2 (ชื่อ / ตำแหน่ง)</label>
                <div className="flex gap-1.5">
                  <input
                    type="text"
                    placeholder="ชื่อพยาน 2"
                    value={form.witness2Name}
                    onChange={(e) => setForm({ ...form, witness2Name: e.target.value })}
                    className="w-1/2 px-2 py-1.5 rounded-xl border border-slate-300 bg-white"
                  />
                  <input
                    type="text"
                    placeholder="ตำแหน่ง"
                    value={form.witness2Position}
                    onChange={(e) => setForm({ ...form, witness2Position: e.target.value })}
                    className="w-1/2 px-2 py-1.5 rounded-xl border border-slate-300 bg-white"
                  />
                </div>
              </div>
              <div className="sm:col-span-4 flex flex-wrap gap-4 pt-1 border-t border-slate-200/80 text-[11px] font-medium text-slate-700">
                <label className="inline-flex items-center gap-1.5 cursor-pointer">
                  <input type="checkbox" checked={includeItems} onChange={(e) => setIncludeItems(e.target.checked)} className="rounded text-indigo-600" />
                  แนบผนวก ก. รายการสินค้า/บริการ ({detail?.items?.length || 0} รายการ)
                </label>
                <label className="inline-flex items-center gap-1.5 cursor-pointer">
                  <input type="checkbox" checked={includeDeliveryConfirm} onChange={(e) => setIncludeDeliveryConfirm(e.target.checked)} className="rounded text-indigo-600" />
                  แสดงข้อความยืนยันการส่งมอบ-รับมอบท้ายผนวก ก.
                </label>
                <label className="inline-flex items-center gap-1.5 cursor-pointer">
                  <input type="checkbox" checked={includeSchedules} onChange={(e) => setIncludeSchedules(e.target.checked)} className="rounded text-indigo-600" />
                  แนบผนวก ข. ตารางงวดชำระ ({detail?.schedules?.length || 0} งวด)
                </label>
                <label className="inline-flex items-center gap-1.5 cursor-pointer text-indigo-700">
                  <input type="checkbox" checked={includePrincipalAnnex} onChange={(e) => setIncludePrincipalAnnex(e.target.checked)} className="rounded text-indigo-600" />
                  แนบผนวก ค. ตารางแยกเงินต้น/ดอกเบี้ย/VAT (ลูกค้าเอกชน)
                </label>
                {includePrincipalAnnex && (
                  <label className="inline-flex items-center gap-1.5">
                    <span>สัดส่วนเงินต้น (%):</span>
                    <input
                      type="number"
                      step="0.00001"
                      value={principalRatio}
                      onChange={(e) => setPrincipalRatio(e.target.value)}
                      className="w-24 px-2 py-0.5 rounded-lg border border-indigo-300 bg-white font-mono text-[11px]"
                    />
                  </label>
                )}
                <label className="inline-flex items-center gap-1.5 cursor-pointer">
                  <input type="checkbox" checked={includeStamp} onChange={(e) => setIncludeStamp(e.target.checked)} className="rounded text-indigo-600" />
                  แสดงตราประทับ & ลายเซ็นฝ่าย{form.party1Role}
                </label>
              </div>
            </div>

            <div className="flex-1 min-h-0 lg:overflow-y-auto space-y-2.5 pr-0.5">
            {includeItems && Array.isArray(detail?.items) && detail.items.length > 0 && (
              <div className="p-2.5 rounded-xl bg-indigo-50/50 border border-indigo-200/70 space-y-2">
                <div className="text-[11px] font-semibold text-indigo-900">ระบุหมายเลขเครื่อง (Serial Number / S/N) สำหรับผนวก ก. (คั่นด้วยลูกน้ำหรือขึ้นบรรทัดใหม่)</div>
                <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5">
                  {detail.items.map((it, idx) => (
                    <div key={idx} className="bg-white p-2 rounded-xl border border-indigo-100">
                      <div className="text-[11px] font-medium text-slate-700 truncate mb-1">
                        {idx + 1}. {it.sku ? `[${it.sku}] ` : ''}{it.item_name} ({Number(it.qty || 0)} {it.unit || 'หน่วย'})
                      </div>
                      <textarea
                        rows={2}
                        placeholder="เช่น PF61WZPZ, PF61Y4V7, ..."
                        value={itemSerials[idx] || ''}
                        onChange={(e) => setItemSerials({ ...itemSerials, [idx]: e.target.value })}
                        className="w-full px-2.5 py-1 rounded-lg border border-slate-200 text-[11px] font-mono"
                      />
                    </div>
                  ))}
                </div>
              </div>
            )}

            <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
              {[
                { key: 'clause1', label: 'ข้อ 1. วัตถุประสงค์และขอบเขตของสัญญา', rows: 3 },
                { key: 'clause2', label: 'ข้อ 2. ระยะเวลาสัญญาและการส่งมอบ', rows: 3 },
                { key: 'clause3', label: 'ข้อ 3. ค่าตอบแทนและเงื่อนไขการชำระเงิน', rows: 4 },
                { key: 'clause4', label: 'ข้อ 4. การบำรุงรักษาและการรับประกัน', rows: 4 },
                { key: 'clause5', label: 'ข้อ 5. กรรมสิทธิ์ การใช้ทรัพย์สิน และความรับผิดชอบ', rows: 4 },
                { key: 'clause6', label: 'ข้อ 6. การผิดสัญญา การผิดนัด และเหตุแห่งการบอกเลิกสัญญา', rows: 4 },
                { key: 'clause7', label: 'ข้อ 7. ผลของการบอกเลิกสัญญา', rows: 4 },
                { key: 'clause8', label: 'ข้อ 8. ภาษีอากร ธุรกรรมอิเล็กทรอนิกส์ และกฎหมายที่ใช้บังคับ', rows: 3 },
                { key: 'clause9', label: 'ข้อ 9. ข้อตกลงเพิ่มเติม ความสมบูรณ์ของสัญญา และการส่งคำบอกกล่าว', rows: 4 }
              ].map((c) => (
                <div key={c.key}>
                  <label className="block text-[11px] font-semibold text-slate-700 mb-1">{c.label}</label>
                  <textarea
                    rows={c.rows}
                    value={form[c.key]}
                    onChange={(e) => setForm({ ...form, [c.key]: e.target.value })}
                    className="w-full px-3 py-2 rounded-xl border border-slate-300 bg-white leading-relaxed"
                  />
                </div>
              ))}
            </div>
            </div>
          </div>
        )}
      </div>
      <ConfirmModal {...confirmProps} />
    </div>
  );
}
