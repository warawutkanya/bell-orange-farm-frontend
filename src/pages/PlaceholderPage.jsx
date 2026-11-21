function PlaceholderPage({ page }) {
  return (
    <section className="placeholder-page">
      <p className="eyebrow">{page.groupTitle}</p>
      <h2>{page.title}</h2>
      <p>{page.description}</p>
      <p className="placeholder-notice">หน้านี้อยู่ระหว่างพัฒนา</p>
    </section>
  )
}

export default PlaceholderPage
