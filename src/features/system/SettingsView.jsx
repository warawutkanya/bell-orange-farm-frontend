import { useState } from 'react'
import { useOrangeFarm } from '../../context/useOrangeFarm.js'
import { adminRoles, requireRole } from '../../navigation/rolePermissions.js'
import { roleLabels } from '../../navigation/pages.js'
import '../erp.css'

const editableLists = [
  { field: 'boxTypes', label: 'รูปแบบกล่อง' },
  { field: 'basketTypes', label: 'ประเภทตะกร้า' },
  { field: 'branches', label: 'รายชื่อสาขา' },
]

function SettingsView({ role }) {
  const {
    masterData,
    setMasterData,
    users,
    createUser,
    boxStock,
    setBoxStock,
    products,
    orangeKgStock,
    setOrangeKgStock,
    stockLots,
    setStockLots,
    setStockThresholds,
  } = useOrangeFarm()
  const [newValues, setNewValues] = useState({})
  const [newGrade, setNewGrade] = useState('')
  const [newUser, setNewUser] = useState({
    username: '',
    displayName: '',
    role: 'staff',
    password: '',
  })
  const [syncUrl, setSyncUrl] = useState(masterData.syncUrl)
  const [error, setError] = useState('')
  const [success, setSuccess] = useState('')

  function addOrangeGrade(event) {
    event.preventDefault()
    setError('')
    if (!requireRole(role, adminRoles, setError)) {
      return
    }
    const grade = newGrade.trim()
    if (!/^\d+$/.test(grade)) {
      setError('รหัสเบอร์ส้มต้องเป็นตัวเลข')
      return
    }
    if (masterData.orangeGrades.includes(grade)) {
      setError(`มีเบอร์ ${grade} อยู่แล้ว`)
      return
    }
    setMasterData((current) => ({ ...current, orangeGrades: [...current.orangeGrades, grade] }))
    setOrangeKgStock((current) => ({ ...current, [grade]: 0 }))
    setStockThresholds((current) => ({ ...current, [grade]: 30 }))
    setNewGrade('')
    setError('')
    setSuccess(`เพิ่มเบอร์ ${grade} แล้ว`)
  }

  function removeOrangeGrade(grade) {
    setError('')
    if (!requireRole(role, adminRoles, setError)) {
      return
    }
    const usedByProducts = products.some(
      (product) =>
        product.grade === grade || Number(product.gradeAllocations?.[grade] || 0) > 0,
    )
    const hasLotStock = stockLots.some(
      (lot) => Number(lot.remainingKgByGrade?.[grade] || 0) > 0,
    )
    if (usedByProducts || hasLotStock || Number(orangeKgStock[grade] || 0) > 0) {
      setError(`ยังลบเบอร์ ${grade} ไม่ได้ เพราะยังมีสินค้า/สต็อกที่ผูกอยู่`)
      return
    }
    setMasterData((current) => ({
      ...current,
      orangeGrades: current.orangeGrades.filter((item) => item !== grade),
    }))
    setOrangeKgStock((current) => {
      const next = { ...current }
      delete next[grade]
      return next
    })
    setStockThresholds((current) => {
      const next = { ...current }
      delete next[grade]
      return next
    })
    setStockLots((current) =>
      current.map((lot) => {
        const remainingKgByGrade = { ...lot.remainingKgByGrade }
        const costByGrade = { ...lot.costByGrade }
        delete remainingKgByGrade[grade]
        delete costByGrade[grade]
        return { ...lot, remainingKgByGrade, costByGrade }
      }),
    )
    setError('')
    setSuccess(`ลบเบอร์ ${grade} แล้ว`)
  }

  function addMasterValue(field) {
    setError('')
    if (!requireRole(role, adminRoles, setError)) {
      return
    }
    const value = (newValues[field] || '').trim()
    if (!value) {
      setError('กรุณาระบุข้อมูลก่อนเพิ่ม')
      return
    }
    if (masterData[field].some((item) => item.toLocaleLowerCase('th-TH') === value.toLocaleLowerCase('th-TH'))) {
      setError('ข้อมูลนี้มีอยู่แล้ว')
      return
    }
    setError('')
    if (field === 'boxTypes') {
      setBoxStock((current) => ({ ...current, [value]: 0 }))
      setMasterData((current) => ({
        ...current,
        boxTypes: [...current.boxTypes, value],
        boxCosts: { ...current.boxCosts, [value]: 0 },
      }))
    } else {
      setMasterData((current) => ({ ...current, [field]: [...current[field], value] }))
    }
    setNewValues((current) => ({ ...current, [field]: '' }))
    setSuccess(`เพิ่ม ${value} แล้ว`)
  }

  function removeMasterValue(field, value) {
    setError('')
    if (!requireRole(role, adminRoles, setError)) {
      return
    }
    if (field === 'boxTypes') {
      const inUse = products.some((product) => product.boxStockKey === value)
      if (inUse || Number(boxStock[value] || 0) > 0) {
        setError(`ยังลบ ${value} ไม่ได้ เพราะมีสินค้าใช้อยู่หรือยังมีกล่องคงเหลือ`)
        return
      }
      setBoxStock((current) => {
        const next = { ...current }
        delete next[value]
        return next
      })
      setMasterData((current) => {
        const boxCosts = { ...current.boxCosts }
        delete boxCosts[value]
        return { ...current, boxTypes: current.boxTypes.filter((item) => item !== value), boxCosts }
      })
      setError('')
      setSuccess(`ลบ ${value} แล้ว`)
      return
    }
    setMasterData((current) => ({ ...current, [field]: current[field].filter((item) => item !== value) }))
    setSuccess(`ลบ ${value} แล้ว`)
    setError('')
  }

  async function addUser(event) {
    event.preventDefault()
    setError('')
    if (!requireRole(role, adminRoles, setError)) {
      return
    }
    const username = newUser.username.trim()
    const displayName = newUser.displayName.trim()
    if (!username || !displayName || newUser.password.length < 8) {
      setError('กรุณาระบุชื่อผู้ใช้ ชื่อที่แสดง และรหัสผ่านอย่างน้อย 8 ตัวอักษร')
      return
    }
    if (users.some((user) => user.username.toLowerCase() === username.toLowerCase())) {
      setError('ชื่อผู้ใช้นี้มีอยู่แล้ว')
      return
    }
    try {
      await createUser({
        username,
        displayName,
        role: newUser.role,
        password: newUser.password,
      })
      setNewUser({ username: '', displayName: '', role: 'staff', password: '' })
      setError('')
      setSuccess(`สร้างบัญชีผู้ใช้ ${username} แล้ว`)
    } catch (requestError) {
      setError(requestError instanceof Error ? requestError.message : 'สร้างบัญชีผู้ใช้ไม่สำเร็จ')
    }
  }

  function saveSyncUrl(event) {
    event.preventDefault()
    setError('')
    if (!requireRole(role, adminRoles, setError)) {
      return
    }
    setMasterData((current) => ({ ...current, syncUrl: syncUrl.trim() }))
    setSuccess('บันทึก URL Realtime Sync ใน State แล้ว')
    setError('')
  }

  return (
    <div className="erp-page">
      <div className="erp-heading">
        <div><p className="eyebrow">ลูกค้าและตั้งค่าระบบ</p><h2>ตั้งค่าระบบ</h2></div>
      </div>
      {error && <p className="erp-error" role="alert">{error}</p>}
      {success && <p className="erp-success" role="status">{success}</p>}
      <section className="erp-card">
        <div className="erp-section-heading"><div><h2>Master Data</h2><p>รายการเหล่านี้ใช้ร่วมกับหน้าคลังและตัวสร้างสินค้า</p></div></div>
        <div className="erp-grid">
          <article className="erp-card master-data-card">
            <h3>เบอร์ส้ม</h3>
            <ul>
              {masterData.orangeGrades.map((grade) => (
                <li key={grade}>
                  <span>{grade === 'juicing' ? 'ส้มคั้น' : `เบอร์ ${grade}`}</span>
                  {grade !== 'juicing' && (
                    <button className="text-button delete-button" type="button" onClick={() => removeOrangeGrade(grade)}>ลบ</button>
                  )}
                </li>
              ))}
            </ul>
            <span className="erp-muted">ลบได้เมื่อไม่มีสต็อกหรือตัวสินค้าใช้งาน</span>
            <form className="erp-inline" onSubmit={addOrangeGrade}>
              <input className="erp-input" aria-label="เพิ่มเบอร์ส้ม" value={newGrade} onChange={(event) => setNewGrade(event.target.value)} />
              <button className="secondary-button" type="submit">เพิ่มเบอร์</button>
            </form>
          </article>
          {editableLists.map(({ field, label }) => (
            <article className="erp-card master-data-card" key={field}>
              <h3>{label}</h3>
              <ul>
                {masterData[field].map((value) => (
                  <li key={value}>
                    <span>{value}</span>
                    <button className="text-button delete-button" type="button" onClick={() => removeMasterValue(field, value)}>ลบ</button>
                  </li>
                ))}
              </ul>
              <div className="erp-inline">
                <input className="erp-input" aria-label={`เพิ่ม${label}`} value={newValues[field] || ''} onChange={(event) => setNewValues((current) => ({ ...current, [field]: event.target.value }))} />
                <button className="secondary-button" type="button" onClick={() => addMasterValue(field)}>เพิ่ม</button>
              </div>
            </article>
          ))}
        </div>
      </section>

      <section className="erp-card">
        <div className="erp-section-heading"><div><h2>บัญชีผู้ใช้งาน</h2><p>บัญชีเหล่านี้ใช้เข้าสู่ระบบ Backend</p></div></div>
        <form className="erp-form-grid settings-user-form" onSubmit={addUser}>
          <div className="erp-field"><label htmlFor="settings-username">ชื่อผู้ใช้</label><input id="settings-username" className="erp-input" value={newUser.username} onChange={(event) => setNewUser((current) => ({ ...current, username: event.target.value }))} /></div>
          <div className="erp-field"><label htmlFor="settings-displayname">ชื่อที่แสดง</label><input id="settings-displayname" className="erp-input" value={newUser.displayName} onChange={(event) => setNewUser((current) => ({ ...current, displayName: event.target.value }))} /></div>
          <div className="erp-field"><label htmlFor="settings-user-password">รหัสผ่าน (อย่างน้อย 8 ตัวอักษร)</label><input id="settings-user-password" type="password" autoComplete="new-password" className="erp-input" value={newUser.password} onChange={(event) => setNewUser((current) => ({ ...current, password: event.target.value }))} /></div>
          <div className="erp-field"><label htmlFor="settings-role">บทบาท</label><select id="settings-role" className="erp-input" value={newUser.role} onChange={(event) => setNewUser((current) => ({ ...current, role: event.target.value }))}>{Object.entries(roleLabels).map(([role, label]) => <option key={role} value={role}>{label}</option>)}</select></div>
          <button className="secondary-button" type="submit">สร้างบัญชีผู้ใช้</button>
        </form>
        <div className="erp-table-wrap">
          <table className="erp-table">
            <thead><tr><th>ชื่อผู้ใช้</th><th>ชื่อที่แสดง</th><th>Role</th></tr></thead>
            <tbody>{users.map((user) => <tr key={user.id}><th scope="row">{user.username}</th><td>{user.displayName}</td><td>{roleLabels[user.role] || user.role}</td></tr>)}</tbody>
          </table>
        </div>
      </section>

      <form className="erp-card erp-form" onSubmit={saveSyncUrl}>
        <div className="erp-section-heading"><div><h2>Realtime Sync</h2><p>ตั้งค่า URL ปลายทางสำหรับเตรียมเชื่อมระบบ</p></div></div>
        <div className="erp-field">
          <label htmlFor="sync-url">URL เชื่อมต่อ</label>
          <input id="sync-url" className="erp-input" type="url" value={syncUrl} onChange={(event) => setSyncUrl(event.target.value)} placeholder="https://example.com/sync" />
        </div>
        <button className="primary-button" type="submit">บันทึก URL</button>
      </form>
    </div>
  )
}

export default SettingsView
