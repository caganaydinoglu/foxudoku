// Çökme kalkanı: beklenmedik bir render hatası tüm uygulamayı beyaz ekrana
// düşürmesin. Kullanıcıya "Yeniden yükle" ve "İlerlemeni dışa aktar" sunar.
import { Component, type ErrorInfo, type ReactNode } from 'react'
import { exportBackup } from '../store/backup'

interface Props {
  children: ReactNode
}
interface State {
  error: Error | null
}

export class ErrorBoundary extends Component<Props, State> {
  state: State = { error: null }

  static getDerivedStateFromError(error: Error): State {
    return { error }
  }

  componentDidCatch(error: Error, info: ErrorInfo) {
    console.error('[FOXUDOKU] beklenmeyen hata:', error, info?.componentStack)
  }

  private downloadBackup = () => {
    try {
      const blob = new Blob([exportBackup()], { type: 'application/json;charset=utf-8' })
      const url = URL.createObjectURL(blob)
      const a = document.createElement('a')
      a.href = url
      a.download = `foxudoku-yedek-${new Date().toISOString().slice(0, 10)}.json`
      a.click()
      URL.revokeObjectURL(url)
    } catch {
      /* yoksay */
    }
  }

  render() {
    if (!this.state.error) return this.props.children
    const isTr = (navigator.language || 'tr').toLowerCase().startsWith('tr')
    return (
      <div className="crash-screen" role="alert">
        <div className="crash-fox">🦊</div>
        <h1>{isTr ? 'Bir şeyler ters gitti' : 'Something went wrong'}</h1>
        <p>
          {isTr
            ? 'Oyun beklenmedik bir hatayla karşılaştı. İlerlemen cihazında güvende; sayfayı yenilemeyi dene.'
            : 'The game hit an unexpected error. Your progress is safe on this device — try reloading the page.'}
        </p>
        <div className="crash-actions">
          <button className="btn" onClick={() => window.location.reload()}>
            {isTr ? 'Yeniden yükle' : 'Reload'}
          </button>
          <button className="btn ghost" onClick={this.downloadBackup}>
            {isTr ? 'İlerlemeni dışa aktar' : 'Export progress'}
          </button>
        </div>
      </div>
    )
  }
}
