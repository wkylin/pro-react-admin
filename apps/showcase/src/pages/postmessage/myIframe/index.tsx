import pageStyles from '../../../styles/pageContent.module.less'
import React, { useState, useEffect } from 'react'
import { getEnv } from '@platform/config/env'

const MyIFrame = () => {
  const parentOrigin = getEnv('IFRAME_ORIGIN')
  const [message, setMessage] = useState<string>()

  const onReceivedMessage = (event: MessageEvent<unknown>) => {
    // check the message source origin as a security measure
    console.log('event.origin', event.origin)
    console.log('parentOrigin', parentOrigin)
    if (event.origin !== parentOrigin) {
      return
    }

    // see notes on checking the data type
    if (typeof event.data === 'string') setMessage(event.data)
  }

  useEffect(() => {
    window.addEventListener('message', onReceivedMessage)

    return () => {
      window.removeEventListener('message', onReceivedMessage)
    }
  })

  if (!message) {
    return (
      <div className={pageStyles.content}>
        <p>no message has been received</p>
      </div>
    )
  }

  return (
    <div className={pageStyles.content}>
      <p>message received: {message}</p>
    </div>
  )
}

export default MyIFrame
