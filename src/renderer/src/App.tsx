import { Card } from './components/Card'
import { StatusPill } from './components/StatusPill'

export function App() {
  return (
    <main className="flex min-h-screen flex-col gap-4 p-4">
      <h1 className="text-2xl">POS Cloud</h1>
      <Card>
        <StatusPill tone="danger" label="Not connected" />
      </Card>
    </main>
  )
}
