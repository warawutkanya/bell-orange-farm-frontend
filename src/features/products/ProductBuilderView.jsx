import { useState } from 'react'
import { useOrangeFarm } from '../../context/useOrangeFarm.js'
import { adminRoles, requireRole } from '../../navigation/rolePermissions.js'
import '../erp.css'

const formatOptions = [
  { id: 'weight', label: 'ชั่ง กก.' },
  { id: 'counted-box', label: 'กล่องนับลูก' },
  { id: 'mixed-box', label: 'กล่องคละเบอร์' },
  { id: 'tiktok-box', label: 'กล่อง TikTok Shop' },
]

const boxWeightByType = {
  'กล่อง TikTok 3 กก.': 3,
  'กล่องหูหิ้วทอง 5 กก.': 5,
  'กล่องลูกฟูก 10 กก.': 10,
  'กล่องคละเบอร์': 5,
  'กิ๊ฟเซ็ต 24 ลูกเบอร์ 5': 6,
}

function ProductBuilderView({ role }) {
  const { products, setProducts, salesChannels, masterData } = useOrangeFarm()
  const [name, setName] = useState('')
  const [format, setFormat] = useState('weight')
  const [grade, setGrade] = useState('4')
  const [selectedGrades, setSelectedGrades] = useState(['3', '4', '5', '6'])
  const [boxType, setBoxType] = useState('กล่อง TikTok 3 กก.')
  const [weightPerUnit, setWeightPerUnit] = useState(3)
  const [basePrice, setBasePrice] = useState('')
  const [error, setError] = useState('')
  const [success, setSuccess] = useState('')

  const isBox = format !== 'weight'
  const isMixed = format === 'mixed-box'
  const fixedWeight = boxWeightByType[boxType] || 3
  const orangeGrades = masterData.orangeGrades.map((id) => ({
    id,
    label: id === 'juicing' ? 'ส้มคั้น' : `เบอร์ ${id}`,
  }))

  function selectFormat(nextFormat) {
    setFormat(nextFormat)
    if (nextFormat === 'tiktok-box') {
      setBoxType('กล่อง TikTok 3 กก.')
      setWeightPerUnit(3)
    } else if (nextFormat === 'counted-box') {
      setBoxType('กิ๊ฟเซ็ต 24 ลูกเบอร์ 5')
      setWeightPerUnit(6)
    } else if (nextFormat === 'mixed-box') {
      setBoxType('กล่องคละเบอร์')
      setWeightPerUnit(5)
    } else {
      setWeightPerUnit(1)
    }
  }

  function toggleGrade(gradeId) {
    setSelectedGrades((current) =>
      current.includes(gradeId)
        ? current.filter((item) => item !== gradeId)
        : [...current, gradeId],
    )
  }

  function submitProduct(event) {
    event.preventDefault()
    setError('')
    setSuccess('')
    if (!requireRole(role, adminRoles, setError)) {
      return
    }
    const trimmedName = name.trim()
    const price = Number(basePrice)
    const weight = format === 'weight' ? 1 : Number(weightPerUnit)
    if (!trimmedName) {
      setError('กรุณาระบุชื่อสินค้า')
      return
    }
    if (!Number.isFinite(price) || price <= 0) {
      setError('ราคาขายเริ่มต้นต้องมากกว่า 0')
      return
    }
    if (!Number.isFinite(weight) || weight <= 0) {
      setError('น้ำหนักส้มที่ใช้ต่อหน่วยต้องมากกว่า 0')
      return
    }
    if (isMixed && selectedGrades.length === 0) {
      setError('กรุณาเลือกเบอร์ส้มสำหรับสินค้าคละเบอร์')
      return
    }
    if (isBox && !masterData.boxTypes.includes(boxType)) {
      setError('กรุณาเลือกกล่องที่มีใน Master Data')
      return
    }

    let id = `custom-${String(products.length + 1).padStart(3, '0')}`
    while (products.some((product) => product.id === id)) {
      id = `custom-${String(Number(id.slice(-3)) + 1).padStart(3, '0')}`
    }
    const gradeAllocations = isMixed
      ? Object.fromEntries(selectedGrades.map((gradeId) => [gradeId, 1 / selectedGrades.length]))
      : undefined
    const product = {
      id,
      name: trimmedName,
      format,
      ...(isMixed ? { gradeAllocations } : { grade }),
      unit: isBox ? 'กล่อง' : 'กก.',
      kgPerUnit: weight,
      ...(isBox ? { boxStockKey: boxType } : {}),
      prices: Object.fromEntries(salesChannels.map((channel) => [channel, price])),
    }

    setProducts((current) => [...current, product])
    setName('')
    setBasePrice('')
    setSuccess(`เพิ่มสินค้า ${trimmedName} ในแคตตาล็อกแล้ว`)
  }

  return (
    <div className="erp-page">
      <div className="erp-heading">
        <div><p className="eyebrow">สินค้าและราคา</p><h2>สร้างสินค้า</h2></div>
        <span className="count-badge">{products.length} รายการในแคตตาล็อก</span>
      </div>
      <form className="erp-card erp-form" onSubmit={submitProduct}>
        <div className="erp-section-heading"><div><h2>กำหนดรูปแบบสินค้าและการตัดสต็อก</h2><p>สินค้าบรรจุกล่องจะตัดส้มตามน้ำหนักและกล่องเปล่าควบคู่กัน</p></div></div>
        <div className="erp-form-grid">
          <div className="erp-field">
            <label htmlFor="builder-name">ชื่อสินค้า</label>
            <input id="builder-name" className="erp-input" value={name} onChange={(event) => setName(event.target.value)} required />
          </div>
          <div className="erp-field">
            <label htmlFor="builder-format">รูปแบบสินค้า</label>
            <select id="builder-format" className="erp-input" value={format} onChange={(event) => selectFormat(event.target.value)}>
              {formatOptions.map((option) => <option key={option.id} value={option.id}>{option.label}</option>)}
            </select>
          </div>
          {!isMixed && (
            <div className="erp-field">
              <label htmlFor="builder-grade">เบอร์ส้มที่ผูก</label>
              <select id="builder-grade" className="erp-input" value={grade} onChange={(event) => setGrade(event.target.value)}>
                {orangeGrades.map((item) => <option key={item.id} value={item.id}>{item.label}</option>)}
              </select>
            </div>
          )}
          {isMixed && (
            <fieldset className="erp-choice-set">
              <legend>เบอร์ส้มในกล่อง (แบ่งสัดส่วนเท่ากัน)</legend>
              {orangeGrades.map((item) => (
                <label key={item.id}>
                  <input type="checkbox" checked={selectedGrades.includes(item.id)} onChange={() => toggleGrade(item.id)} />
                  {item.label}
                </label>
              ))}
            </fieldset>
          )}
          {isBox && (
            <div className="erp-field">
              <label htmlFor="builder-box">กล่องเปล่าที่ใช้</label>
              <select
                id="builder-box"
                className="erp-input"
                value={boxType}
                onChange={(event) => {
                  setBoxType(event.target.value)
                  if (format === 'tiktok-box') {
                    setWeightPerUnit(boxWeightByType[event.target.value] || 3)
                  }
                }}
              >
                {masterData.boxTypes.map((type) => <option key={type} value={type}>{type}</option>)}
              </select>
            </div>
          )}
          {isBox && (
            <div className="erp-field">
              <label htmlFor="builder-weight">น้ำหนักส้มต่อกล่อง (กก.)</label>
              <input
                id="builder-weight"
                className="erp-input"
                type="number"
                min="0.1"
                step="0.1"
                value={format === 'tiktok-box' ? fixedWeight : weightPerUnit}
                readOnly={format === 'tiktok-box'}
                onChange={(event) => setWeightPerUnit(event.target.value)}
              />
            </div>
          )}
          <div className="erp-field">
            <label htmlFor="builder-price">ราคาขายเริ่มต้น (บาท / {isBox ? 'กล่อง' : 'กก.'})</label>
            <input id="builder-price" className="erp-input" type="number" min="0.01" step="0.01" value={basePrice} onChange={(event) => setBasePrice(event.target.value)} required />
          </div>
        </div>
        {error && <p className="erp-error" role="alert">{error}</p>}
        {success && <p className="erp-success" role="status">{success}</p>}
        <button className="primary-button" type="submit">เพิ่มสินค้า</button>
      </form>

      <section className="erp-card">
        <div className="erp-section-heading"><div><h2>รูปแบบที่รองรับ</h2></div></div>
        <div className="erp-grid">{formatOptions.map((option, index) => (
          <article className="erp-card" key={option.id}><strong>{index + 1}. {option.label}</strong></article>
        ))}</div>
      </section>
    </div>
  )
}

export default ProductBuilderView
