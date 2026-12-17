import { Bloom, EffectComposer, ToneMapping, Vignette } from '@react-three/postprocessing'
import { ToneMappingMode } from 'postprocessing'

/** Studio post-processing: selective HDR bloom on LED strips & red safety lasers, subtle lens vignette, ACES Filmic. */
export function PostEffects() {
  return (
    <EffectComposer multisampling={0}>
      <Bloom mipmapBlur luminanceThreshold={1.05} intensity={0.48} radius={0.62} />
      <Vignette eskil={false} offset={0.22} darkness={0.4} />
      <ToneMapping mode={ToneMappingMode.ACES_FILMIC} />
    </EffectComposer>
  )
}
