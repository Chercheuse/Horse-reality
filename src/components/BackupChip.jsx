import { Link } from 'react-router-dom'

export default function BackupChip({ settings }) {
  const last = [settings.lastBackupAt, settings.lastDriveBackupAt].filter(Boolean).sort().pop()
  const days = last ? Math.floor((Date.now() - new Date(last)) / 86400000) : null
  const tone = days === null || days > 7 ? 'bad' : days > 2 ? 'warn' : 'good'
  const text = days === null ? 'Never backed up' : days === 0 ? 'Backed up today' : `Backed up ${days} day${days > 1 ? 's' : ''} ago`
  return <Link to="/backup" className={`chip chip-${tone}`}><span className="dot" />{text}</Link>
}
