function Dashboard({ oranges }) {
  return (
    <div className="dashboard-page">
      <section className="welcome-panel">
        <div>
          <p className="eyebrow">ภาพรวมสวนส้ม</p>
          <h2>ภาพรวมข้อมูลส้ม</h2>
          <p>จัดการและติดตามข้อมูลส้มในสวน</p>
        </div>
        <span className="orange-illustration" aria-hidden="true">
          🍊
        </span>
      </section>

      <section className="stat-card" aria-label="จำนวนรายการส้ม">
        <div className="stat-icon" aria-hidden="true">
          🍃
        </div>
        <div>
          <p className="stat-label">จำนวนรายการส้ม</p>
          <p className="stat-value">{oranges.length}</p>
        </div>
      </section>

      <section className="records-section">
        <div className="section-heading">
          <div>
            <h2>รายการส้ม</h2>
            <p>ข้อมูลส้มทั้งหมดในระบบ</p>
          </div>
          <span className="count-badge">{oranges.length} รายการ</span>
        </div>
        {oranges.length === 0 ? (
          <p className="empty-state">ยังไม่มีข้อมูลส้ม เพิ่มรายการได้ที่เมนูจัดการข้อมูล</p>
        ) : (
          <ul className="orange-list">
            {oranges.map((orange) => (
              <li className="orange-list-item" key={orange.id}>
                <span className="list-fruit-icon" aria-hidden="true">
                  🍊
                </span>
                <span>{orange.name}</span>
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  )
}

export default Dashboard
