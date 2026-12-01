import { memo } from 'react'
import { getSvgAsset } from '../svg-assets'

export const SvgArchitectureThumbnail = memo(function SvgArchitectureThumbnail({ diagramId }: { diagramId: string }) {
  return <div className="arch-card-preview" aria-hidden="true"><img src={getSvgAsset(diagramId).url} alt="" /></div>
})
