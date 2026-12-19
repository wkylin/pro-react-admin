import pageStyles from '../../../../styles/pageContent.module.less'
import React from 'react'
import { useSearchParams } from 'react-router-dom'
import { Alert } from 'antd'
import { FixTabPanel } from '@pro-react-admin/business-ui'

const AngularDemo = () => {
  const [searchParams] = useSearchParams()
  const term = searchParams.get('id')
  return (
    <FixTabPanel fill={false}>
      <div className={pageStyles.content}>
        <Alert
          title="Angular Demo"
          description="This is a demo page for Angular technology stack."
          type="success"
          showIcon
        />
        <span>Search Id: {term}</span>
      </div>
    </FixTabPanel>
  )
}

export default AngularDemo
