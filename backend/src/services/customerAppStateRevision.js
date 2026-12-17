export async function getCustomerAppStateRevision(executor) {
  const [rows] = await executor.execute(
    `SELECT customer_state.revision,
            farm_state.revision AS farm_revision,
            customer_state.state_id IS NOT NULL AS snapshot_exists
     FROM farm_state
     LEFT JOIN customer_app_state AS customer_state
       ON customer_state.state_id = ?
     WHERE farm_state.state_id = ?`,
    ['main', 'main'],
  )
  if (rows.length === 0) {
    throw new Error('ไม่พบ Snapshot ERP สำหรับตรวจสอบ revision')
  }

  const snapshotExists = Boolean(rows[0].snapshot_exists)
  const revision = snapshotExists ? Number(rows[0].revision) : 1
  const farmRevision = Number(rows[0].farm_revision)
  if (
    !Number.isSafeInteger(revision) ||
    revision < 1 ||
    !Number.isSafeInteger(farmRevision) ||
    farmRevision < 1
  ) {
    throw new Error('revision ของข้อมูลระบบไม่ถูกต้อง')
  }
  return { revision, farmRevision, snapshotExists }
}
