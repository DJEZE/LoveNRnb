'use client'

import Script from 'next/script'
import { usePathname } from 'next/navigation'
import { useEffect, useRef } from 'react'
import { isMetaExcludedPath, shouldSendPageView } from '@/lib/meta/events'
import { trackPageView, pixelId } from '@/lib/meta/pixel'

/**
 * Ticket pages carry order and QR secrets in the URL. Analytics stays off
 * those routes so page views do not collect them. Admin and scan routes are
 * excluded from customer advertising tracking. Every other page keeps the same tags.
 *
 * The bootstrap snippet inits the pixel and does not send PageView. This
 * component sends one PageView per client route, including the first load,
 * after fbq exists.
 */
export function SiteAnalytics() {
  const pathname = usePathname()
  const pathRef = useRef(pathname)
  pathRef.current = pathname
  const lastSent = useRef<string | null>(null)
  const excluded = isMetaExcludedPath(pathname)

  function sendPageView() {
    const path = pathRef.current
    const ready = typeof window !== 'undefined' && !!window.fbq && !!pixelId()
    if (!shouldSendPageView({ pathname: path, lastSentPath: lastSent.current, pixelReady: ready })) return
    lastSent.current = path
    trackPageView()
  }

  useEffect(() => {
    if (isMetaExcludedPath(pathname)) return
    sendPageView()
    if (lastSent.current === pathname) return
    const timer = window.setInterval(() => {
      sendPageView()
      if (lastSent.current === pathname) window.clearInterval(timer)
    }, 250)
    const stop = window.setTimeout(() => window.clearInterval(timer), 8000)
    return () => {
      window.clearInterval(timer)
      window.clearTimeout(stop)
    }
  }, [pathname])

  if (excluded) return null

  const pid = pixelId()

  return (
    <>
      <Script src="https://cdn.amplitude.com/script/b62c1eec1c46d2963a218a94de0163ea.js" strategy="lazyOnload" />
      <Script id="amplitude-init" strategy="lazyOnload">{`
        window.amplitude && window.amplitude.init("b62c1eec1c46d2963a218a94de0163ea", undefined, {
          autocapture: {
            attribution: true,
            pageViews: true,
            sessions: true,
            formInteractions: true,
            fileDownload: true,
            elementInteractions: true,
            frustrationInteractions: true,
            networkTracking: true,
            webVitals: true
          }
        });
      `}</Script>
      <Script id="clarity-init" strategy="lazyOnload">{`
        (function(c,l,a,r,i,t,y){
          c[a]=c[a]||function(){(c[a].q=c[a].q||[]).push(arguments)};
          t=l.createElement(r);t.async=1;t.src="https://www.clarity.ms/tag/"+i;
          y=l.getElementsByTagName(r)[0];y.parentNode.insertBefore(t,y);
        })(window, document, "clarity", "script", "ygwwg2nuso");
      `}</Script>
      <Script src="https://www.googletagmanager.com/gtag/js?id=G-L914X2JP6G" strategy="lazyOnload" />
      <Script id="gtag-init" strategy="lazyOnload">{`
        window.dataLayer = window.dataLayer || [];
        function gtag(){dataLayer.push(arguments);}
        gtag('js', new Date());
        gtag('config', 'G-L914X2JP6G');
      `}</Script>
      {pid && (
        <>
          <Script id="meta-pixel" strategy="afterInteractive" onLoad={() => sendPageView()}>{`
            !function(f,b,e,v,n,t,s)
            {if(f.fbq)return;n=f.fbq=function(){n.callMethod?
            n.callMethod.apply(n,arguments):n.queue.push(arguments)};
            if(!f._fbq)f._fbq=n;n.push=n;n.loaded=!0;n.version='2.0';
            n.queue=[];t=b.createElement(e);t.async=!0;
            t.src=v;s=b.getElementsByTagName(e)[0];
            s.parentNode.insertBefore(t,s)}(window, document,'script',
            'https://connect.facebook.net/en_US/fbevents.js');
            fbq('init', '${pid}');
          `}</Script>
          <noscript>
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img height="1" width="1" style={{ display: 'none' }}
              src={`https://www.facebook.com/tr?id=${pid}&ev=PageView&noscript=1`}
              alt=""
            />
          </noscript>
        </>
      )}
    </>
  )
}
