import './globals.css'

export const metadata = { title: 'Live Quiz' }

export default function RootLayout({ children }) {
  return (
    <html lang="en">
      <body>{children}</body>
    </html>
  )
}
