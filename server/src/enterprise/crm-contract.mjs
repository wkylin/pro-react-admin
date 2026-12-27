import assert from 'node:assert/strict'

// Use fresh tenants in the isolated SQLite and in-memory PostgreSQL test databases.
export async function verifyCrmContract(t, service) {
  const password = 'CrmTesting12345!'
  const signIn = async (tenantId, email) =>
    service.authenticate((await service.login({tenantId, email, password})).token)
  async function createTenant(tenantId) {
    const email = 'manager@crm.test'
    await service.bootstrap({ tenantId, tenantName: tenantId, name: 'Manager', email, password })
    return signIn(tenantId, email)
  }
  const manager = await createTenant('crm-team')
  const otherManager = await createTenant('crm-other')
  async function member(code, permissions) {
    const email = code + '@crm.test'
    await service.write(manager,'roles','create',undefined,{code,name:code,permissions})
    await service.write(manager,'users','create',undefined,{name:code,email,role:code,status:'active',password})
    return signIn(manager.tenantId,email)
  }
  const seller = await member('seller',['crm:read','crm:create'])
  const editor = await member('editor',['crm:read','crm:update'])
  const viewer = await member('observer',['crm:read'])
  const noEmail = await member('no-email',['crm:read','deny:crm:email'])
  const noPhone = await member('no-phone',['crm:read','deny:crm:phone'])
  const noContactFields = await member('no-contact-fields',['crm:read','deny:crm:email','deny:crm:phone'])
  const noRead = await member('blocked',['crm:create','crm:update'])
  const customers = 'customers'
  const deals = 'opportunities'
  const followUps = 'follow-ups'
  const draft = {company:'First_Contact%',contact:'Liu',email:'liu@example.test'}
  const create = async (user, resource, body) => service.writeCrm(user,resource,undefined,body)
  const update = async (user, resource, id, body) => service.writeCrm(user,resource,id,body)
  const customer = await create(seller,customers,draft)
  const customerId = customer.id
  const deal = {customerId, title:'Promotion', amount:'100.01', expectedCloseOn:'2028-02-29'}
  const follow = {customerId,kind:'call',content:'Agreed terms',nextFollowUpOn:'2027-01-31'}
  const summary = async () => (await service.listCrm(viewer,deals,{customerId})).summary
  const transition = async (id,expectedStage,stage,reason) =>
    update(editor,deals,id,{expectedStage,stage,...(reason===undefined?{}:{lostReason:reason})})

  await t.test('customer ownership, tenant isolation and team permissions', async () => {
    assert.equal(customer.owner,seller.user.id)
    assert.equal(customer.ownerName,seller.user.name)
    assert.equal(customer.status,'lead')
    assert.deepEqual(await service.getCrm(viewer,customers,customerId),customer)
    assert.equal((await service.listCrm(otherManager,customers,{})).total,0)
    await assert.rejects(async()=>service.getCrm(otherManager,customers,customerId),{status:404})
    await assert.rejects(create(otherManager,followUps,follow),{status:404})
    await assert.rejects(create(otherManager,deals,deal),{status:404})
    await assert.rejects(update(otherManager,customers,customerId,{company:'Other'}),{status:404})
    await assert.rejects(create(seller,customers,{...draft,owner:otherManager.user.id}),{code:'invalid_owner'})
    await assert.rejects(create(seller,customers,{...draft,status:'customer'}),{code:'unknown_field'})
    await assert.rejects(service.listCrm(noRead,customers,{}),{status:403})
    await assert.rejects(create(noRead,customers,draft),{status:403})
    await assert.rejects(update(noRead,customers,customerId,{contact:'Another contact'}),{status:403})
    await assert.rejects(create(viewer,customers,draft),{status:403})
    await assert.rejects(update(seller,customers,customerId,{contact:'New contact'}),{status:403})
    const changed=await update(editor,customers,customerId,{owner:editor.user.id,contact:'Wang'})
    assert.equal(changed.ownerName,'editor')
    assert.equal(changed.company,draft.company)
    assert.equal(changed.status,'lead')
    await create(seller,customers,{...draft,company:'FirstXContact two'})
    assert.equal((await service.listCrm(viewer,customers,{search:'_contact%'})).total,1)
    assert.equal((await service.listCrm(viewer,customers,{owner:editor.user.id,status:'lead'})).total,1)
    await assert.rejects(service.listCrm(viewer,customers,{pageSize:201}),{code:'invalid_pagination'})
  })

  await t.test('customer search excludes fields hidden by the caller’s permissions', async () => {
    await create(seller,customers,{
      company:'Scope Search Co',
      contact:'Visible Person',
      email:'confidential-search@example.test',
      phone:'18873000901',
    })
    const total = async (user, search) => (await service.listCrm(user,customers,{search})).total
    assert.equal(await total(viewer,'confidential-search@'),1)
    assert.equal(await total(viewer,'18873000901'),1)
    assert.equal(await total(noEmail,'confidential-search@'),0)
    assert.equal(await total(noEmail,'18873000901'),1)
    assert.equal(await total(noPhone,'confidential-search@'),1)
    assert.equal(await total(noPhone,'18873000901'),0)
    assert.equal(await total(noContactFields,'confidential-search@'),0)
    assert.equal(await total(noContactFields,'18873000901'),0)
    assert.equal(await total(noContactFields,'Scope Search Co'),1)
    assert.equal(await total(noContactFields,'Visible Person'),1)
  })

  await t.test('valid dates and related follow-ups update the schedule only when provided', async () => {
    await assert.rejects(create(seller,followUps,{...follow,nextFollowUpOn:'2027-02-29'}),{code:'invalid_date'})
    await assert.rejects(create(seller,followUps,{...follow,kind:'sms'}),{code:'invalid_kind'})
    const call = await create(seller,followUps,follow)
    assert.equal(call.customerName,draft.company)
    await create(seller,followUps,{customerId,kind:'note',content:'Contract sent'})
    assert.equal((await service.getCrm(viewer,customers,customerId)).nextFollowUpOn,follow.nextFollowUpOn)
    const page = await service.listCrm(viewer,followUps,{customerId,search:'agreed'})
    assert.deepEqual(page, {items:[call],total:1})
  })

  await t.test('stage preconditions, exact cents, lost reason, conversion and filtered summaries', async (stages) => {
    for (const amount of ['1.234',0,'-10','100000000.01']) {
      await assert.rejects(create(seller,deals,{...deal,amount}),{code:'invalid_amount'})
    }
    const first=await create(seller,deals,deal)
    const second=await create(seller,deals,{...deal,title:'Service',amount:'99.99'})
    assert.equal(first.customerName,draft.company)
    assert.equal(first.amountCents,10001)
    assert.equal(first.stage,'discovery')
    const page=await service.listCrm(viewer,deals,{pageSize:1,stage:'discovery',customerId})
    assert.equal(page.items.length,1)
    assert.equal(page.total,2)
    assert.deepEqual(page.summary,{openCount:2,openAmountCents:20000,wonAmountCents:0})
    assert.equal((await service.listCrm(viewer,deals,{search:'service'})).total,1)
    await assert.rejects(transition(first.id,'discovery','won'),{code:'invalid_stage'})
    await assert.rejects(transition(second.id,'discovery','lost'),{code:'invalid_lost_reason'})
    const lost=await transition(second.id,'discovery','lost','Budget unavailable')
    assert.equal(lost.lostReason,'Budget unavailable')
    assert.equal((await service.getCrm(viewer,customers,customerId)).status,'lead')
    await assert.rejects(transition(second.id,'discovery','proposal'),{status:409,code:'stale_stage'})
    await transition(first.id,'discovery','proposal')
    await assert.rejects(transition(first.id,'discovery','proposal'),{status:409,code:'stale_stage'})
    await transition(first.id,'proposal','negotiation')
    await stages.test('audit failure rolls back both writes',async (subtest)=>{
      subtest.mock.method(service,'audit',()=>{throw new Error('audit_unavailable')})
      await assert.rejects(transition(first.id,'negotiation','won'),/audit_unavailable/)
      assert.equal((await service.getCrm(viewer,deals,first.id)).stage,'negotiation')
      assert.equal((await service.getCrm(viewer,customers,customerId)).status,'lead')
    })
    const won=await transition(first.id,'negotiation','won')
    assert.equal(won.stage,'won')
    assert.equal((await service.getCrm(viewer,customers,customerId)).status,'customer')
    assert.deepEqual(await summary(),{openCount:0,openAmountCents:0,wonAmountCents:10001})
    const audit=await service.list(manager,'audit',{search:'crm_opportunities'})
    assert.equal(audit.items.filter((item)=>item.recordId===first.id && item.action==='won').length,1)
  })
}
