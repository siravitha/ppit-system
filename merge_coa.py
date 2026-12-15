import openpyxl
from openpyxl import Workbook
from openpyxl.styles import Font, Alignment, PatternFill, Border, Side
from openpyxl.utils import get_column_letter
from collections import OrderedDict

coa_file = r'c:/Users/LENOVO V15 G6/Downloads/ห้างหุ้นส่วนจำกัด แปซิฟิก พลัส ไอที_ChartOfAccount_(202.xlsx'
gl_file  = r'c:/Users/LENOVO V15 G6/Desktop/ห้างหุ้นส่วนจำกัด แปซิฟิก พลัส ไอที_GL_11111_59997_ทั้งหมด.xlsx'

# Read COA
wb_coa = openpyxl.load_workbook(coa_file, data_only=True)
ws_coa = wb_coa.active
coa_data = OrderedDict()
for r in range(7, ws_coa.max_row + 1):
    code, thai, eng, typ = (ws_coa.cell(r, i).value for i in range(1, 5))
    if code is None:
        continue
    code_str = str(code).strip()
    if code_str not in coa_data:
        coa_data[code_str] = {'thai': thai or '', 'eng': eng or '', 'type': typ or ''}
    else:
        if not coa_data[code_str]['thai'] and thai:
            coa_data[code_str]['thai'] = thai
        if not coa_data[code_str]['eng'] and eng:
            coa_data[code_str]['eng'] = eng
print(f'COA accounts: {len(coa_data)}')

# Read GL
wb_gl = openpyxl.load_workbook(gl_file, data_only=True)
ws_gl = wb_gl.active
gl_accounts = OrderedDict()
for r in range(7, ws_gl.max_row + 1):
    code, thai = ws_gl.cell(r, 1).value, ws_gl.cell(r, 5).value
    if code is None:
        continue
    code_str = str(code).strip()
    if code_str not in gl_accounts:
        gl_accounts[code_str] = {'thai': thai or '', 'tx_count': 0}
    elif thai and not gl_accounts[code_str]['thai']:
        gl_accounts[code_str]['thai'] = thai
    gl_accounts[code_str]['tx_count'] += 1
print(f'GL unique accounts: {len(gl_accounts)}')

def get_type(code):
    c = code.split('.')[0][0]
    return {'1':'สินทรัพย์','2':'หนี้สิน','3':'ส่วนของเจ้าของ','4':'รายได้','5':'ค่าใช้จ่าย',
            '6':'รายได้','7':'ค่าใช้จ่าย','8':'รายได้','9':'ค่าใช้จ่าย'}.get(c, '')

all_codes = set(coa_data) | set(gl_accounts)
merged = []
for code in sorted(all_codes, key=lambda x: x.split('.')[0]):
    co, gl = coa_data.get(code, {}), gl_accounts.get(code, {})
    merged.append({'code': code,
                   'thai': co.get('thai') or gl.get('thai',''),
                   'eng':  co.get('eng',''),
                   'type': co.get('type') or get_type(code),
                   'in_coa': code in coa_data, 'in_gl': code in gl_accounts,
                   'tx_count': gl.get('tx_count', 0)})

# Write output
out_file = r'c:/Users/LENOVO V15 G6/Downloads/ผังบัญชี_ใหม่_รวม.xlsx'
wb_out = Workbook()
ws = wb_out.active
ws.title = 'ผังบัญชีใหม่'

hf  = Font(bold=True, color='FFFFFF', size=11)
hfl = PatternFill('solid', fgColor='2F5496')
coaf = PatternFill('solid', fgColor='E2EFDA')
glf  = PatternFill('solid', fgColor='FFF2CC')
secf = PatternFill('solid', fgColor='D6E4F0')
thin = Side(style='thin', color='BFBFBF')
bdr  = Border(left=thin, right=thin, top=thin, bottom=thin)

headers = ['รหัสบัญชี','ชื่อบัญชี (ไทย)','Account Name (EN)','ประเภท','ใน COA','ใน GL','#รายการ GL','หมายเหตุ']
for ci, h in enumerate(headers, 1):
    c = ws.cell(1, ci, h)
    c.font, c.fill, c.border = hf, hfl, bdr
    c.alignment = Alignment(horizontal='center', wrap_text=True, vertical='center')

ri, prev_type = 2, None
for row in merged:
    if row['type'] != prev_type:
        prev_type = row['type']
        ws.cell(ri, 1, f'══ {row["type"]} ══')
        for ci in range(1, len(headers)+1):
            ws.cell(ri, ci).fill, ws.cell(ri, ci).font = secf, Font(bold=True, size=10)
        ri += 1
    remark = 'พบใน GL เท่านั้น → ตรวจสอบชื่อ/หมวด' if (row['in_gl'] and not row['in_coa']) else ''
    vals = [row['code'], row['thai'], row['eng'], row['type'],
            '✓' if row['in_coa'] else '', '✓' if row['in_gl'] else '',
            row['tx_count'] if row['tx_count'] else '', remark]
    fill = glf if (row['in_gl'] and not row['in_coa']) else (coaf if (row['in_coa'] and not row['in_gl']) else PatternFill())
    for ci, v in enumerate(vals, 1):
        c = ws.cell(ri, ci, v)
        c.border, c.fill, c.alignment = bdr, fill, Alignment(vertical='center')
    ri += 1

for i, w in enumerate([14, 58, 58, 16, 9, 9, 12, 42], 1):
    ws.column_dimensions[get_column_letter(i)].width = w
ws.freeze_panes = 'A2'
ws.auto_filter.ref = f'A1:H{ri-1}'
wb_out.save(out_file)

coa_only = sum(1 for m in merged if m['in_coa'] and not m['in_gl'])
gl_only  = sum(1 for m in merged if m['in_gl'] and not m['in_coa'])
both     = sum(1 for m in merged if m['in_coa'] and m['in_gl'])
print(f'\nOK  ->  {out_file}')
print(f'Total : {len(merged)}  |  Both: {both}  |  COA only: {coa_only}  |  GL only: {gl_only}')
