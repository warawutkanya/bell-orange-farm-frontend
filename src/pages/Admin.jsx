import { useState } from 'react'

function Admin({ oranges, onAdd, onEdit, onDelete }) {
  const [name, setName] = useState('')
  const [editingId, setEditingId] = useState(null)
  const [validationError, setValidationError] = useState('')

  function resetForm() {
    setName('')
    setEditingId(null)
    setValidationError('')
  }

  function handleSubmit(event) {
    event.preventDefault()
    const trimmedName = name.trim()

    if (!trimmedName) {
      setValidationError('Enter an orange name.')
      return
    }

    const duplicate = oranges.some(
      (orange) =>
        orange.id !== editingId &&
        orange.name.toLocaleLowerCase() === trimmedName.toLocaleLowerCase(),
    )

    if (duplicate) {
      setValidationError('An orange with this name already exists.')
      return
    }

    if (editingId) {
      onEdit(editingId, trimmedName)
    } else {
      onAdd(trimmedName)
    }

    resetForm()
  }

  function startEditing(orange) {
    setEditingId(orange.id)
    setName(orange.name)
    setValidationError('')
  }

  function handleDelete(id) {
    onDelete(id)
    if (editingId === id) {
      resetForm()
    }
  }

  return (
    <div className="admin-page">
      <section className="form-card">
        <div className="section-heading">
          <div>
            <h2>{editingId ? 'Edit orange' : 'Add an orange'}</h2>
            <p>Manage the orange names in your farm records.</p>
          </div>
        </div>
        <form className="orange-form" onSubmit={handleSubmit} noValidate>
          <label htmlFor="orange-name">Orange name</label>
          <div className="form-controls">
            <input
              id="orange-name"
              name="name"
              type="text"
              value={name}
              onChange={(event) => {
                setName(event.target.value)
                setValidationError('')
              }}
              placeholder="e.g. Valencia"
              aria-invalid={Boolean(validationError)}
              aria-describedby={validationError ? 'name-error' : undefined}
            />
            <button className="primary-button" type="submit">
              {editingId ? 'Save changes' : 'Add orange'}
            </button>
            {editingId && (
              <button className="secondary-button" type="button" onClick={resetForm}>
                Cancel
              </button>
            )}
          </div>
          {validationError && (
            <p className="form-error" id="name-error" role="alert">
              {validationError}
            </p>
          )}
        </form>
      </section>

      <section className="records-section">
        <div className="section-heading">
          <div>
            <h2>Orange records</h2>
            <p>Edit or remove a name from the list.</p>
          </div>
          <span className="count-badge">{oranges.length} records</span>
        </div>
        {oranges.length === 0 ? (
          <p className="empty-state">Your list is empty. Add your first orange above.</p>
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
                    aria-label={`Edit ${orange.name}`}
                  >
                    Edit
                  </button>
                  <button
                    className="text-button delete-button"
                    type="button"
                    onClick={() => handleDelete(orange.id)}
                    aria-label={`Delete ${orange.name}`}
                  >
                    Delete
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
