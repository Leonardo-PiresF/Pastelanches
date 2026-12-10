import { useRef, useState } from 'react'
import Foto from '../../components/Foto.jsx'
import { BANNERS, FOTOS } from '../../lib/config.js'
import { enviarFoto } from '../../lib/db.js'

// Foto de produto, promoção ou banner: escolhe uma das fotos do site ou envia uma nova
// do computador ou do celular. A imagem é reduzida antes de subir.
export default function CampoFoto({ valor, aoMudar, rotulo = 'Foto', banner = false, semFoto = 'Sem foto', comTitulo = false }) {
  const entrada = useRef(null)
  const [estado, setEstado] = useState('')
  const galeria = banner ? Object.entries(BANNERS).map(([src, b]) => [src, b.nome]) : FOTOS
  const daGaleria = !valor || galeria.some(([src]) => src === valor)

  async function enviar(e) {
    const arquivo = e.target.files[0]
    e.target.value = ''
    if (!arquivo) return
    setEstado('Enviando…')
    try {
      await aoMudar(await enviarFoto(arquivo, { maior: banner ? 2000 : 1200 }))
      setEstado('')
    } catch (erro) {
      setEstado(erro.message)
    }
  }

  return (
    <div className={`campo-foto ${comTitulo ? 'com-titulo' : ''}`}>
      {comTitulo && <span className="campo-foto-titulo">{rotulo}</span>}
      <span className="campo-foto-previa">{valor ? <Foto src={valor} alt="" className="miniatura" /> : <span className="miniatura foto-vazia" />}</span>
      <div className="campo-foto-controles">
        <select aria-label={rotulo} value={daGaleria ? valor ?? '' : 'propria'} onChange={(e) => e.target.value !== 'propria' && aoMudar(e.target.value || null)}>
          <option value="">{semFoto}</option>
          {!daGaleria && <option value="propria">Foto enviada</option>}
          {galeria.map(([src, nome]) => <option key={src} value={src}>{nome}</option>)}
        </select>
        <button type="button" className="botao botao-secundario" onClick={() => entrada.current.click()}>Enviar foto</button>
        <input ref={entrada} type="file" accept="image/*" hidden onChange={enviar} />
        {estado && <small role="status">{estado}</small>}
      </div>
    </div>
  )
}
