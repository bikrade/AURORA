import { memo } from 'react'
import { getSvgAsset } from '../svg-assets'

export const SvgArchitectureThumbnail = memo(function SvgArchitectureThumbnail({ diagramId, light }: { diagramId: string; light: boolean }) {
  return <div className="arch-card-preview" aria-hidden="true"><img src={getSvgAsset(diagramId, light).url} alt="" /></div>
})
