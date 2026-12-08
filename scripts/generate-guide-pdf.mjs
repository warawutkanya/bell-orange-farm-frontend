import { readFile } from 'node:fs/promises'
import { dirname, join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { chromium } from '@playwright/test'

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..')
const manual = await readFile(join(root, 'USER_GUIDE_TH.md'), 'utf8')
const testGuide = await readFile(join(root, 'USER_TEST_GUIDE_TH.md'), 'utf8')
const dictionary = await readFile(join(root, 'docs', 'DATABASE_DICTIONARY_TH.md'), 'utf8')
const includeFullSystem = process.argv.includes('--full-system')
const quickCheckSql = `SELECT o.order_id, o.customer_name, o.channel, o.total_amount,
       o.pre_order, o.allocated, o.status, o.created_at,
       (SELECT COUNT(*) FROM order_items oi
        WHERE oi.order_id = o.order_id) AS item_rows,
       (SELECT COALESCE(SUM(oi.quantity), 0) FROM order_items oi
        WHERE oi.order_id = o.order_id) AS item_qty,
       (SELECT COUNT(*) FROM stock_reservations sr
        WHERE sr.order_id = o.order_id) AS reservation_rows
FROM orders o
WHERE o.order_id = 'ใส่เลขบิลจากหน้าเว็บ'
LIMIT 1;`

function escapeHtml(text) {
  return text
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
}

function renderInline(text) {
  return escapeHtml(text)
    .replace(/`([^`]+)`/g, '<code>$1</code>')
    .replace(/\*\*([^*]+)\*\*/g, '<strong>$1</strong>')
    .replace(/\[([^\]]+)\]\(([^)]+)\)/g, '<a href="$2">$1</a>')
}

function renderMarkdown(markdown) {
  const lines = markdown.replace(/\r/g, '').split('\n')
  let html = ''
  let index = 0

  while (index < lines.length) {
    const line = lines[index]
    if (line.startsWith('```')) {
      const codeLines = []
      index += 1
      while (index < lines.length && !lines[index].startsWith('```')) {
        codeLines.push(lines[index])
        index += 1
      }
      index += 1
      html += `<pre><code>${escapeHtml(codeLines.join('\n'))}</code></pre>`
      continue
    }

    if (!line.trim()) {
      index += 1
      continue
    }

    if (line.startsWith('|')) {
      const tableLines = []
      while (index < lines.length && lines[index].startsWith('|')) {
        tableLines.push(lines[index])
        index += 1
      }
      const cells = (row) => row.replace(/^\|/, '').replace(/\|$/, '').split('|').map((cell) => cell.trim())
      const rows = tableLines.filter((row) => !/^\|?\s*:?-{3,}/.test(row))
      if (rows.length) {
        html += '<table><thead><tr>'
        html += cells(rows[0]).map((cell) => `<th>${renderInline(cell)}</th>`).join('')
        html += '</tr></thead><tbody>'
        html += rows.slice(1).map((row) =>
          `<tr>${cells(row).map((cell) => `<td>${renderInline(cell)}</td>`).join('')}</tr>`,
        ).join('')
        html += '</tbody></table>'
      }
      continue
    }

    const heading = line.match(/^(#{1,6})\s+(.*)$/)
    if (heading) {
      const level = heading[1].length
      html += `<h${level}>${renderInline(heading[2])}</h${level}>`
      index += 1
      continue
    }

    if (/^\s*---+\s*$/.test(line)) {
      html += '<hr>'
      index += 1
      continue
    }

    if (/^>\s?/.test(line)) {
      const quotes = []
      while (index < lines.length && /^>\s?/.test(lines[index])) {
        quotes.push(lines[index].replace(/^>\s?/, ''))
        index += 1
      }
      html += quotes.map((quote) => `<blockquote>${renderInline(quote)}</blockquote>`).join('')
      continue
    }

    const listMatch = line.match(/^\s*([-*+]|\d+\.)\s+(.*)$/)
    if (listMatch) {
      const ordered = /^\d+\.$/.test(listMatch[1])
      const items = []
      while (index < lines.length) {
        const item = lines[index].match(/^\s*([-*+]|\d+\.)\s+(.*)$/)
        if (!item || /^\d+\.$/.test(item[1]) !== ordered) break
        items.push(`<li>${renderInline(item[2])}</li>`)
        index += 1
      }
      html += `<${ordered ? 'ol' : 'ul'}>${items.join('')}</${ordered ? 'ol' : 'ul'}>`
      continue
    }

    const paragraph = [line.trim()]
    index += 1
    while (
      index < lines.length &&
      lines[index].trim() &&
      !/^(#{1,6}\s|```|\||>\s?|\s*[-*+]\s+|\s*\d+\.\s+|---+$)/.test(lines[index])
    ) {
      paragraph.push(lines[index].trim())
      index += 1
    }
    html += `<p>${renderInline(paragraph.join(' '))}</p>`
  }

  return html
}

const html = `<!doctype html>
<html lang="th">
<head>
<meta charset="utf-8">
<style>
@page { size: A4; margin: 15mm 13mm 17mm; }
* { box-sizing: border-box; }
body { font-family: "Leelawadee UI", Tahoma, sans-serif; font-size: 9.2pt; line-height: 1.42; color: #1f2937; }
h1 { font-size: 20pt; color: #123b2b; border-bottom: 2px solid #d97706; padding-bottom: 5px; margin: 0 0 12px; }
h2 { font-size: 15pt; color: #174e39; margin: 18px 0 7px; border-bottom: 1px solid #d1d5db; padding-bottom: 3px; }
h3 { font-size: 11.5pt; color: #92400e; margin: 13px 0 5px; }
h4 { font-size: 10pt; margin: 10px 0 4px; }
p { margin: 4px 0 7px; orphans: 3; widows: 3; }
ul, ol { margin: 4px 0 8px; padding-left: 22px; }
li { margin: 2px 0; }
table { width: 100%; border-collapse: collapse; margin: 7px 0 12px; font-size: 7.6pt; line-height: 1.25; }
thead { display: table-header-group; }
th { background: #e8f1ec; color: #123b2b; font-weight: bold; text-align: left; }
th, td { border: 1px solid #bcc8c1; padding: 4px 5px; vertical-align: top; overflow-wrap: anywhere; }
tr { break-inside: avoid; }
code { font-family: Consolas, "Courier New", monospace; font-size: .88em; color: #7c2d12; overflow-wrap: anywhere; }
pre { white-space: pre-wrap; overflow-wrap: anywhere; background: #f3f4f6; border: 1px solid #d1d5db; padding: 8px; font-size: 7pt; line-height: 1.25; }
pre code { color: #111827; }
blockquote { border-left: 3px solid #d97706; padding: 5px 10px; margin: 8px 0; background: #fff7ed; }
a { color: #14532d; text-decoration: underline; }
hr { border: 0; border-top: 1px solid #d1d5db; margin: 12px 0; }
.cover { min-height: 255mm; display: flex; flex-direction: column; justify-content: center; text-align: center; break-after: page; }
.cover h1 { font-size: 28pt; border: 0; }
.cover p { font-size: 13pt; }
.cover .meta { font-size: 10pt; color: #4b5563; }
.cover .badge { display: inline-block; margin: 12px auto; padding: 7px 14px; background: #e8f1ec; border: 1px solid #9ab8a5; border-radius: 8px; font-weight: bold; color: #174e39; }
.quick-check { break-after: page; }
.manual { break-after: page; }
.test-guide { break-after: page; }
.dictionary { break-before: page; }
</style>
</head>
<body>
<section class="cover">
  <h1>${includeFullSystem ? 'คู่มือใช้งานและทดสอบ<br>ระบบสวนส้มทั้งระบบ' : 'คู่มือใช้งานเว็บไซต์<br>และพจนานุกรมฐานข้อมูล'}</h1>
  <p>ระบบจัดการสวนส้ม Orange Farm</p>
  <p class="meta">สำหรับ Admin, คนรับออเดอร์, พนักงาน และผู้ดูแล TiDB<br>ฉบับตรวจทาน 3 ธันวาคม 2026</p>
  <div class="badge">${includeFullSystem ? 'คู่มือทุก Role • ทดสอบทุกโมดูล • SQL ตรวจ 27 ตาราง' : 'คู่มือภาษาไทย • ขั้นตอนใช้งาน • SQL ตรวจสอบ'}</div>
  <p class="meta">${includeFullSystem ? 'เว็บ Vercel ส่ง API ไปยัง Render Staging ตามสภาพแวดล้อมที่ยืนยันไว้' : 'ฉบับรวมคู่มือใช้งานและพจนานุกรมฐานข้อมูล'}</p>
  <p class="meta">คู่มือนี้อธิบายขั้นตอน ไม่ใช่หลักฐานว่าทำ CRUD จริงครบทุกหน้าจอ</p>
</section>
${includeFullSystem ? `<section class="quick-check">
  <h1>เริ่มตรวจบิลจากหน้าเว็บและฐานข้อมูล</h1>
  <p><strong>เป้าหมาย:</strong> เปิดเว็บ Vercel ที่ใช้งานจริง ซึ่งส่งคำขอ API ไป Render Staging ตามการตั้งค่าปัจจุบัน แล้วตรวจใน TiDB ฐานเดียวกับ Render</p>
  <ol>
    <li>เปิดเว็บและเข้าสู่ระบบด้วยบัญชีทดสอบที่ได้รับอนุญาต ตรวจว่าไม่มีข้อความผิดพลาดการซิงค์</li>
    <li>สร้างบิล QA ปกติจำนวน 1 ชิ้นจากสินค้าที่มีสต็อก แล้วจดเลขบิลจากหน้าเว็บ</li>
    <li>เปิด TiDB SQL Editor ที่เชื่อมฐาน Staging ของ Render และแทนข้อความในเงื่อนไขด้วยเลขบิล</li>
    <li>ตรวจว่าแถวบิล รายการสินค้า และการจองสต็อกตรงกับสิ่งที่เห็นบนเว็บ</li>
  </ol>
  <pre><code>${escapeHtml(quickCheckSql)}</code></pre>
  <p>บิลปกติ 1 ชิ้นควรได้ <code>item_rows = 1</code>, <code>item_qty = 1</code>, <code>pre_order = 0</code>, <code>allocated = 1</code>, สถานะเริ่มต้น <code>pending</code> และมีรายการจองสต็อกอย่างน้อยหนึ่งรายการ</p>
  <p><strong>อย่าเลือกฐานจากชื่ออย่างเดียว:</strong> ตรวจ <code>SELECT DATABASE();</code> ให้แน่ใจว่าเป็นฐาน Staging เดียวกับ Render ห้ามใช้ SQL เขียนข้อมูลกับ Production และอย่าบันทึกบิลซ้ำเมื่อยังไม่ทราบผลการซิงค์</p>
</section>` : ''}
<section class="manual">${renderMarkdown(manual)}</section>
${includeFullSystem ? `<section class="test-guide">${renderMarkdown(testGuide)}</section>` : ''}
<section class="dictionary">${renderMarkdown(dictionary)}</section>
</body>
</html>`

const output = join(
  root,
  'docs',
  includeFullSystem ? 'orange-farm-full-system-guide-th.pdf' : 'orange-farm-complete-guide-th.pdf',
)
const browser = await chromium.launch({ headless: true })
try {
  const page = await browser.newPage()
  await page.setContent(html, { waitUntil: 'load' })
  await page.evaluate(() => document.fonts.ready)
  const bodyText = await page.locator('body').innerText()
  if (!/[\u0E00-\u0E7F]/.test(bodyText)) {
    throw new Error('Rendered guide does not contain readable Thai text')
  }
  await page.pdf({
    path: output,
    format: 'A4',
    printBackground: true,
    displayHeaderFooter: true,
    headerTemplate: '<div style="font:8px Tahoma,sans-serif;width:100%;text-align:right;padding:0 13mm;color:#6b7280">Orange Farm • คู่มือการใช้งานและฐานข้อมูล</div>',
    footerTemplate: '<div style="font:8px Tahoma,sans-serif;width:100%;text-align:center;color:#6b7280"><span class="pageNumber"></span> / <span class="totalPages"></span></div>',
    margin: { top: '18mm', bottom: '18mm', left: '13mm', right: '13mm' },
  })
  console.log(`Generated ${output}`)
} finally {
  await browser.close()
}
