import { useState } from 'react'

function Admin({ oranges, onAdd, onEdit, onDelete }) {
  const [name, setName] = useState('')
  const [editingId, setEditingId] = useState(null)
  const [validationError, setValidationError] = useState('')
  const [actionError, setActionError] = useState('')
  const [isSubmitting, setIsSubmitting] = useState(false)
  const [deletingId, setDeletingId] = useState(null)
  const isBusy = isSubmitting || deletingId !== null

  function resetForm() {
    setName('')
    setEditingId(null)
    setValidationError('')
    setActionError('')
  }

  async function handleSubmit(event) {
    event.preventDefault()
    const trimmedName = name.trim()

    if (!trimmedName) {
      setValidationError('กรุณากรอกชื่อส้ม')
      return
    }

    const duplicate = oranges.some(
      (orange) =>
        orange.id !== editingId &&
        orange.name.toLocaleLowerCase() === trimmedName.toLocaleLowerCase(),
    )

    if (duplicate) {
      setValidationError('มีชื่อส้มนี้อยู่แล้ว')
      return
    }

    setActionError('')
    setIsSubmitting(true)
    try {
      if (editingId) {
        await onEdit(editingId, trimmedName)
      } else {
        await onAdd(trimmedName)
      }
      resetForm()
    } catch (error) {
      setActionError(error instanceof Error ? error.message : 'บันทึกข้อมูลส้มไม่สำเร็จ')
    } finally {
      setIsSubmitting(false)
    }
  }

  function startEditing(orange) {
    setEditingId(orange.id)
    setName(orange.name)
    setValidationError('')
    setActionError('')
  }

  async function handleDelete(id) {
    setActionError('')
    setDeletingId(id)
    try {
      await onDelete(id)
      if (editingId === id) {
        resetForm()
      }
    } catch (error) {
      setActionError(error instanceof Error ? error.message : 'ลบข้อมูลส้มไม่สำเร็จ')
    } finally {
      setDeletingId(null)
    }
  }

  return (
    <div className="admin-page">
      <section className="form-card">
        <div className="section-heading">
          <div>
            <h2>{editingId ? 'แก้ไขข้อมูลส้ม' : 'เพิ่มข้อมูลส้ม'}</h2>
            <p>จัดการรายการส้มในสวน</p>
          </div>
        </div>
        <form className="orange-form" onSubmit={handleSubmit} noValidate>
          <label htmlFor="orange-name">ชื่อส้ม</label>
          <div className="form-controls">
            <input
              id="orange-name"
              name="name"
              type="text"
              value={name}
              disabled={isBusy}
              onChange={(event) => {
                setName(event.target.value)
                setValidationError('')
                setActionError('')
              }}
              placeholder="เช่น วาเลนเซีย"
              aria-invalid={Boolean(validationError)}
              aria-describedby={validationError ? 'name-error' : undefined}
            />
            <button className="primary-button" type="submit" disabled={isBusy}>
              {isSubmitting ? 'กำลังบันทึก...' : editingId ? 'บันทึกการแก้ไข' : 'เพิ่มรายการ'}
            </button>
            {editingId && (
              <button
                className="secondary-button"
                type="button"
                onClick={resetForm}
                disabled={isBusy}
              >
                ยกเลิก
              </button>
            )}
          </div>
          {validationError && (
            <p className="form-error" id="name-error" role="alert">
              {validationError}
            </p>
          )}
          {actionError && (
            <p className="form-error" role="alert">
              {actionError}
            </p>
          )}
        </form>
      </section>

      <section className="records-section">
        <div className="section-heading">
          <div>
            <h2>รายการส้ม</h2>
            <p>แก้ไขหรือลบรายการส้ม</p>
          </div>
          <span className="count-badge">{oranges.length} รายการ</span>
        </div>
        {oranges.length === 0 ? (
          <p className="empty-state">ยังไม่มีข้อมูล เพิ่มรายการแรกได้จากแบบฟอร์มด้านบน</p>
        ) : (
          <ul className="admin-list">
            {oranges.map((orange) => (
              <li className="admin-list-item" key={orange.id}>
                <span className="list-fruit-icon" aria-hidden="true">
                  🍊
                </span>
                <span className="admin-orange-name">{orange.name}</span>
                <div className="item-actions">
                  <button
                    className="text-button"
                    type="button"
                    onClick={() => startEditing(orange)}
                    aria-label={`แก้ไข ${orange.name}`}
                    disabled={isBusy}
                  >
                    แก้ไข
                  </button>
                  <button
                    className="text-button delete-button"
                    type="button"
                    onClick={() => handleDelete(orange.id)}
                    aria-label={`ลบ ${orange.name}`}
                    disabled={isBusy}
                  >
                    {deletingId === orange.id ? 'กำลังลบ...' : 'ลบ'}
                  </button>
                </div>
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  )
}

export default Admin
