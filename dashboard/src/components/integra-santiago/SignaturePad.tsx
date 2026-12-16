'use client'

import React, { useEffect, useRef, useState } from 'react'
import { Eraser, Lock, PenTool } from 'lucide-react'

interface SignaturePadProps {
  value: string
  onChange: (dataUrl: string) => void
  signerName?: string
  signerRole?: string
  locked?: boolean
}

export default function SignaturePad({
  value,
  onChange,
  signerName = '',
  signerRole = '',
  locked = false,
}: SignaturePadProps) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null)
  const [drawing, setDrawing] = useState(false)

  useEffect(() => {
    const canvas = canvasRef.current
    if (!canvas) return
    const ctx = canvas.getContext('2d')
    if (!ctx) return
    ctx.fillStyle = '#ffffff'
    ctx.fillRect(0, 0, canvas.width, canvas.height)
    if (value) {
      const img = new Image()
      img.onload = () => {
        ctx.drawImage(img, 0, 0, canvas.width, canvas.height)
      }
      img.src = value
    }
  }, [value])

  const getCoords = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const canvas = canvasRef.current
    if (!canvas) return { x: 0, y: 0 }
    const rect = canvas.getBoundingClientRect()
    const scaleX = canvas.width / rect.width
    const scaleY = canvas.height / rect.height
    return {
      x: (e.clientX - rect.left) * scaleX,
      y: (e.clientY - rect.top) * scaleY,
    }
  }

  const handlePointerDown = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (locked) return
    const canvas = canvasRef.current
    if (!canvas) return
    const ctx = canvas.getContext('2d')
    if (!ctx) return
    canvas.setPointerCapture(e.pointerId)
    const { x, y } = getCoords(e)
    ctx.strokeStyle = '#0f172a'
    ctx.lineWidth = 2.6
    ctx.lineCap = 'round'
    ctx.lineJoin = 'round'
    ctx.beginPath()
    ctx.moveTo(x, y)
    setDrawing(true)
  }

  const handlePointerMove = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (!drawing || locked) return
    const canvas = canvasRef.current
    if (!canvas) return
    const ctx = canvas.getContext('2d')
    if (!ctx) return
    const { x, y } = getCoords(e)
    ctx.lineTo(x, y)
    ctx.stroke()
  }

  const handlePointerUp = () => {
    if (!drawing) return
    setDrawing(false)
    const canvas = canvasRef.current
    if (!canvas) return
    const ctx = canvas.getContext('2d')
    if (ctx && (signerName.trim() || signerRole.trim())) {
      // Estampa nombre y cargo directamente en la base del recuadro de firma Draw
      ctx.fillStyle = '#ffffff'
      ctx.fillRect(0, canvas.height - 30, canvas.width, 30)
      ctx.strokeStyle = '#cbd5e1'
      ctx.lineWidth = 1
      ctx.beginPath()
      ctx.moveTo(16, canvas.height - 29)
      ctx.lineTo(canvas.width - 16, canvas.height - 29)
      ctx.stroke()
      ctx.fillStyle = '#0f172a'
      ctx.font = 'bold 14px sans-serif'
      const label = [signerName.trim(), signerRole.trim()].filter(Boolean).join(' · ')
      ctx.fillText(label, 18, canvas.height - 10)
    }
    onChange(canvas.toDataURL('image/png'))
  }

  const clearSignature = () => {
    const canvas = canvasRef.current
    if (!canvas) return
    const ctx = canvas.getContext('2d')
    if (!ctx) return
    ctx.fillStyle = '#ffffff'
    ctx.fillRect(0, 0, canvas.width, canvas.height)
    onChange('')
  }

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '10px', flexWrap: 'wrap' }}>
        <label className="is-label" style={{ display: 'flex', alignItems: 'center', gap: '6px', marginBottom: 0 }}>
          <PenTool size={16} color={locked ? '#b45309' : '#059669'} />
          Firma Digital de Recepción Conforme (Excluyente)
        </label>
        {!locked && (
          <button type="button" onClick={clearSignature} className="is-btn is-btn-light">
            <Eraser size={15} />
            Limpiar firma
          </button>
        )}
      </div>

      {locked ? (
        <div
          style={{
            borderRadius: '12px',
            border: '2px dashed #f59e0b',
            background: '#fffbeb',
            padding: '22px 16px',
            textAlign: 'center',
            color: '#92400e',
          }}
        >
          <div style={{ display: 'inline-flex', alignItems: 'center', gap: '8px', fontWeight: 800, fontSize: '14px' }}>
            <Lock size={18} />
            Firma bloqueada hasta ingresar datos de quien recibe
          </div>
          <p style={{ fontSize: '13px', margin: '6px 0 0', color: '#78350f' }}>
            Es <strong>excluyente</strong> completar arriba el <strong>Nombre Completo</strong> y el <strong>Cargo (Directora / Encargada)</strong> antes de pasar el teléfono para firmar la recepción conforme.
          </p>
        </div>
      ) : (
        <>
          <div
            style={{
              background: '#f0fdf4',
              border: '1px solid #86efac',
              borderRadius: '10px',
              padding: '8px 12px',
              fontSize: '13px',
              color: '#065f46',
              display: 'flex',
              justifyContent: 'space-between',
              gap: '8px',
              flexWrap: 'wrap',
            }}
          >
            <span>
              <strong>Recibe conforme:</strong> {signerName.trim()}
            </span>
            <span>
              <strong>Cargo / Encargada:</strong> {signerRole.trim()}
            </span>
          </div>
          <div
            style={{
              overflow: 'hidden',
              borderRadius: '12px',
              border: '2px dashed #059669',
              background: '#ffffff',
            }}
          >
            <canvas
              ref={canvasRef}
              width={640}
              height={215}
              onPointerDown={handlePointerDown}
              onPointerMove={handlePointerMove}
              onPointerUp={handlePointerUp}
              onPointerLeave={handlePointerUp}
              style={{ width: '100%', height: '195px', touchAction: 'none', cursor: 'crosshair', display: 'block' }}
            />
          </div>
          <p style={{ fontSize: '13px', color: '#475569', margin: 0 }}>
            Firme con el dedo en pantalla. Su <strong>nombre, cargo y firma</strong> quedarán estampados juntos en el Acta PDF oficial.
          </p>
        </>
      )}
    </div>
  )
}
