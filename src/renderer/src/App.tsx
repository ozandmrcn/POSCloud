import { useEffect, useState } from 'react'

export function App() {
  const [version, setVersion] = useState('')

  useEffect(() => {
    void window.posCloud.getAppInfo().then((info) => setVersion(info.version))
  }, [])

  return (
    <>
      <h1>POS Cloud</h1>
      <p>{version}</p>
    </>
  )
}
