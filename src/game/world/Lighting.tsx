export function Lighting() {
  return (
    <>
      <ambientLight intensity={1.2} />
      <directionalLight
        castShadow
        position={[15, 30, 10]}
        intensity={2}
        shadow-mapSize={[2048, 2048]}
        shadow-bias={-0.0005}
        shadow-normalBias={0.03}
      >
        <orthographicCamera attach="shadow-camera" args={[-36, 36, 36, -36, 1, 80]} />
      </directionalLight>
    </>
  )
}
