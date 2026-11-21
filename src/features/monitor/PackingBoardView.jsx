import './monitor.css'

const channels = [
  { name: 'The Mall', orangeKg: 120, boxes: 24 },
  { name: 'TikTok', orangeKg: 85, boxes: 17 },
  { name: 'ราดหน้า', orangeKg: 40, boxes: 8 },
  { name: 'ขายส่ง (กก.)', orangeKg: 210, boxes: 0 },
  { name: 'ทั่วไป (กล่อง)', orangeKg: 95, boxes: 19 },
]

function PackingBoardView() {
  const totals = channels.reduce(
    (result, channel) => ({
      orangeKg: result.orangeKg + channel.orangeKg,
      boxes: result.boxes + channel.boxes,
    }),
    { orangeKg: 0, boxes: 0 },
  )

  return (
    <div className="monitor-page">
      <div className="monitor-heading">
        <div>
          <p className="eyebrow">มอนิเตอร์โรงแพ็ค</p>
          <h2>สรุปยอดแพ็คประจำวัน</h2>
        </div>
        <span className="sample-data-badge">ข้อมูลตัวอย่าง</span>
      </div>

      <p className="monitor-demo-note">
        วันที่ {new Date().toLocaleDateString('th-TH')} · ตัวเลขตัวอย่าง ยังไม่เชื่อมกับออเดอร์จริง
      </p>

      <div className="packing-totals">
        <section className="stat-card">
          <div>
            <p className="stat-label">ส้มที่ต้องแพ็คทั้งหมด</p>
            <p className="stat-value">{totals.orangeKg.toLocaleString('th-TH')} กก.</p>
          </div>
        </section>
        <section className="stat-card">
          <div>
            <p className="stat-label">จำนวนกล่องทั้งหมด</p>
            <p className="stat-value">{totals.boxes.toLocaleString('th-TH')} ใบ</p>
          </div>
        </section>
      </div>

      <section className="records-section">
        <div className="section-heading">
          <div>
            <h3>ยอดแยกตามช่องทางขาย</h3>
            <p>ปริมาณส้มและจำนวนกล่องที่ต้องเตรียม</p>
          </div>
          <span className="count-badge">{channels.length} ช่องทาง</span>
        </div>

        <div className="packing-table-wrap">
          <table className="packing-table">
            <thead>
              <tr>
                <th scope="col">ช่องทางขาย</th>
                <th scope="col">ส้ม (กก.)</th>
                <th scope="col">กล่อง (ใบ)</th>
              </tr>
            </thead>
            <tbody>
              {channels.map((channel) => (
                <tr key={channel.name}>
                  <th scope="row">{channel.name}</th>
                  <td>{channel.orangeKg.toLocaleString('th-TH')}</td>
                  <td>{channel.boxes.toLocaleString('th-TH')}</td>
                </tr>
              ))}
            </tbody>
            <tfoot>
              <tr>
                <th scope="row">รวม</th>
                <td>{totals.orangeKg.toLocaleString('th-TH')}</td>
                <td>{totals.boxes.toLocaleString('th-TH')}</td>
              </tr>
            </tfoot>
          </table>
        </div>
      </section>
    </div>
  )
}

export default PackingBoardView
