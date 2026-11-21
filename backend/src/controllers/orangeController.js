import pool from '../config/database.js'
import orangeEvents from '../events/orangeEvents.js'

function parseOrangeId(value) {
  if (!/^\d+$/.test(value)) {
    return null
  }

  const id = Number(value)
  return Number.isSafeInteger(id) && id > 0 ? id : null
}

function validateOrangeName(value) {
  if (typeof value !== 'string') {
    return null
  }

  const name = value.trim()
  const characterCount = [...name].length
  return characterCount > 0 && characterCount <= 100 ? name : null
}

export async function getOranges(req, res, next) {
  try {
    const [rows] = await pool.execute('SELECT id, name FROM oranges ORDER BY id')
    return res.status(200).json(rows)
  } catch (error) {
    return next(error)
  }
}

export async function createOrange(req, res, next) {
  const name = validateOrangeName(req.body?.name)
  if (name === null) {
    return res.status(400).json({
      error: 'ชื่อส้มต้องไม่เว้นว่างและต้องมีความยาวไม่เกิน 100 ตัวอักษร',
    })
  }

  try {
    const [result] = await pool.execute('INSERT INTO oranges (name) VALUES (?)', [name])
    orangeEvents.emit('changed')
    return res.status(201).json({ id: result.insertId, name })
  } catch (error) {
    return next(error)
  }
}

export async function updateOrange(req, res, next) {
  const id = parseOrangeId(req.params.id)
  if (id === null) {
    return res.status(400).json({ error: 'รหัสรายการส้มต้องเป็นจำนวนเต็มบวก' })
  }

  const name = validateOrangeName(req.body?.name)
  if (name === null) {
    return res.status(400).json({
      error: 'ชื่อส้มต้องไม่เว้นว่างและต้องมีความยาวไม่เกิน 100 ตัวอักษร',
    })
  }

  try {
    const [result] = await pool.execute('UPDATE oranges SET name = ? WHERE id = ?', [name, id])

    if (result.affectedRows === 0) {
      const [existingRows] = await pool.execute('SELECT id FROM oranges WHERE id = ?', [id])
      if (existingRows.length === 0) {
        return res.status(404).json({ error: 'ไม่พบรายการส้ม' })
      }
    }

    orangeEvents.emit('changed')
    return res.status(200).json({ id, name })
  } catch (error) {
    return next(error)
  }
}

export async function deleteOrange(req, res, next) {
  const id = parseOrangeId(req.params.id)
  if (id === null) {
    return res.status(400).json({ error: 'รหัสรายการส้มต้องเป็นจำนวนเต็มบวก' })
  }

  try {
    const [result] = await pool.execute('DELETE FROM oranges WHERE id = ?', [id])
    if (result.affectedRows === 0) {
      return res.status(404).json({ error: 'ไม่พบรายการส้ม' })
    }

    orangeEvents.emit('changed')
    return res.status(204).end()
  } catch (error) {
    return next(error)
  }
}
