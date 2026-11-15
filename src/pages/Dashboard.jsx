function Dashboard({ oranges }) {
  return (
    <div className="dashboard-page">
      <section className="welcome-panel">
        <div>
          <p className="eyebrow">FARM OVERVIEW</p>
          <h2>Your orange records at a glance</h2>
          <p>Keep track of the orange varieties in your farm.</p>
        </div>
        <span className="orange-illustration" aria-hidden="true">
          🍊
        </span>
      </section>

      <section className="stat-card" aria-label="Orange record total">
        <div className="stat-icon" aria-hidden="true">
          🍃
        </div>
        <div>
          <p className="stat-label">TOTAL ORANGE RECORDS</p>
          <p className="stat-value">{oranges.length}</p>
        </div>
      </section>

      <section className="records-section">
        <div className="section-heading">
          <div>
            <h2>Orange varieties</h2>
            <p>All orange names currently in your records.</p>
          </div>
          <span className="count-badge">{oranges.length} records</span>
        </div>
        {oranges.length === 0 ? (
          <p className="empty-state">No orange records yet. Add one from the Admin page.</p>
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
