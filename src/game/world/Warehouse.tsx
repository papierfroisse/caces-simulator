import { CuboidCollider, RigidBody } from '@react-three/rapier'

const WIDTH = 40
const LENGTH = 60
const WALL_HEIGHT = 5
const WALL_THICKNESS = 0.4

const WALLS: { position: [number, number, number]; size: [number, number, number] }[] = [
  { position: [0, WALL_HEIGHT / 2, LENGTH / 2], size: [WIDTH, WALL_HEIGHT, WALL_THICKNESS] },
  { position: [0, WALL_HEIGHT / 2, -LENGTH / 2], size: [WIDTH, WALL_HEIGHT, WALL_THICKNESS] },
  { position: [WIDTH / 2, WALL_HEIGHT / 2, 0], size: [WALL_THICKNESS, WALL_HEIGHT, LENGTH] },
  { position: [-WIDTH / 2, WALL_HEIGHT / 2, 0], size: [WALL_THICKNESS, WALL_HEIGHT, LENGTH] },
]

const GRID_SIZE = Math.max(WIDTH, LENGTH)

/** Empty warehouse: floor, four walls and a 2 m grid to read speed and distance. */
export function Warehouse() {
  return (
    <>
      <RigidBody type="fixed" colliders={false}>
        <CuboidCollider args={[WIDTH / 2, 0.5, LENGTH / 2]} position={[0, -0.5, 0]} friction={0.8} />
        <mesh receiveShadow rotation-x={-Math.PI / 2}>
          <planeGeometry args={[WIDTH, LENGTH]} />
          <meshStandardMaterial color="#9a9d9f" roughness={0.95} />
        </mesh>
        {WALLS.map(({ position, size: [x, y, z] }) => (
          <group key={position.join()} position={position}>
            <CuboidCollider args={[x / 2, y / 2, z / 2]} friction={0.2} />
            <mesh receiveShadow>
              <boxGeometry args={[x, y, z]} />
              <meshStandardMaterial color="#c9ced2" roughness={0.9} />
            </mesh>
          </group>
        ))}
      </RigidBody>
      <gridHelper args={[GRID_SIZE, GRID_SIZE / 2, '#6f7376', '#85898c']} position-y={0.005} />
    </>
  )
}
