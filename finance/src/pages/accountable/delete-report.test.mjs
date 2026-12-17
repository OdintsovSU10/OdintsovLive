import test from 'node:test'
import assert from 'node:assert/strict'
import { deleteReportFilesFirst } from './delete-report.mjs'

function fixture() {
  const calls=[]
  return {calls, steps:{check:async()=>{calls.push('check');return 'r'}, entries:async()=>[{id:'a'},{id:'b'}],
    clear:async id=>{calls.push(id)}, finish:async()=>{calls.push('finish');return 'r'}}}
}
test('delete finalizes only after access and all entry files',async()=>{
  const {steps,calls}=fixture()
  await deleteReportFilesFirst('r',steps)
  assert.deepEqual(calls,['check','a','b','finish'])
})
test('failed preflight does not touch files',async()=>{
  const {steps,calls}=fixture()
  await assert.rejects(deleteReportFilesFirst('wrong',steps),/недоступен/)
  assert.deepEqual(calls,['check'])
})
test('partial storage failure stops before DB deletion',async()=>{
  const {steps,calls}=fixture()
  await assert.rejects(deleteReportFilesFirst('r',{...steps,clear:async id=>{await steps.clear(id);if(id==='b') throw Error('Storage')}}),/Часть файлов.*Storage/)
  assert.deepEqual(calls,['check','a','b'])
})
test('missing DB confirmation does not claim rollback or success',async()=>{
  const {steps}=fixture()
  await assert.rejects(deleteReportFilesFirst('r',{...steps,finish:async()=>null}),/удаление отчёта не подтверждено/)
})
