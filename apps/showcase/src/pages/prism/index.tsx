import pageStyles from '../../styles/pageContent.module.less'
import React from 'react'

import { Highlight, themes } from 'prism-react-renderer'

import { FixTabPanel } from '@pro-react-admin/business-ui'

import styles from './index.module.less'

const exampleCode = `
const GroceryItem: React.FC<GroceryItemProps> = ({ item }) => {
  return (
    <div>
      <h2>{item.name}</h2>
      <p>Price: {item.price}</p>
      <p>Quantity: {item.quantity}</p>
    </div>
  );
}
`.trim()

const PrismRender = () => (
  <FixTabPanel fill={false}>
    <div className={pageStyles.content}>
      <h3>Welcome to prism-react-renderer!</h3>
      <Highlight theme={themes.dracula} code={exampleCode} language="jsx">
        {({ style, tokens, getLineProps, getTokenProps }) => (
          <pre className={styles.pre} style={style}>
            {tokens.map((line, i) => (
              <div key={i} {...getLineProps({ line, className: styles.line })}>
                <span className={styles['line-no']}>{i + 1}</span>
                {line.map((token, key) => (
                  <span key={key} {...getTokenProps({ token })} />
                ))}
              </div>
            ))}
          </pre>
        )}
      </Highlight>
    </div>
  </FixTabPanel>
)

export default PrismRender
