import{a as e,d as t,n,r,t as i}from"./controls-DsjWfhU2.js";import{Ft as a,It as o,Ot as s,ot as c,v as l}from"./index-BbepmOYr.js";import{glassSkin as u}from"./glass-skin-BtM-uIKG.js";import{a as d,i as f,n as p,r as m}from"./page-Bc8W58Ke.js";import"./glass-collection-hDDbFhIv.js";var h={name:`loader-circle`,size:24,node:[[`path`,{d:`M21 12a9 9 0 1 1-6.219-8.56`,key:`13zald`}]],aliases:[`loader-2`]};h.node;var g=a(h),_=o();function v({title:t,format:n,buttonState:a,onTitleChange:o,onFormatChange:c,onPreview:l}){let u=t.trim()?void 0:`请输入封面标题`,f=a===`pending`;return(0,_.jsxs)(`form`,{className:`eu-proof-fields`,onSubmit:e=>{e.preventDefault(),!u&&a===`ready`&&l()},children:[(0,_.jsx)(r,{label:`封面标题`,value:t,maxLength:40,error:u,onChange:e=>o(e.currentTarget.value)}),(0,_.jsx)(e,{label:`封面画幅`,value:n,onChange:e=>c(e.currentTarget.value),children:d.map(e=>(0,_.jsx)(`option`,{value:e.id,children:e.label},e.id))}),(0,_.jsx)(i,{type:`submit`,variant:`outline`,"aria-haspopup":`dialog`,pending:f,isDisabled:!!u||a===`disabled`,children:f?(0,_.jsxs)(_.Fragment,{children:[`准备预览`,(0,_.jsx)(g,{size:16,"data-eu-icon-state":`pending`,"aria-hidden":`true`})]}):(0,_.jsxs)(_.Fragment,{children:[`预览封面`,(0,_.jsx)(s,{size:16,"data-eu-icon-action":`expand`,"aria-hidden":`true`})]})})]})}var y=m(`import { LoaderCircle, Maximize2 } from 'lucide-react'
import { GlassButton, GlassField, GlassSelect } from '../../src/glass/index.js'
import { formats, type CoverFormProps } from './model.js'

export function CoverForm({ title, format, buttonState, onTitleChange, onFormatChange, onPreview }: CoverFormProps) {
  const error = title.trim() ? undefined : '请输入封面标题'
  const pending = buttonState === 'pending'
  return <form className="eu-proof-fields" onSubmit={event => {
    event.preventDefault()
    if (!error && buttonState === 'ready') onPreview()
  }}>
    <GlassField label="封面标题" value={title} maxLength={40} error={error}
      onChange={event => onTitleChange(event.currentTarget.value)} />
    <GlassSelect label="封面画幅" value={format}
      onChange={event => onFormatChange(event.currentTarget.value)}>
      {formats.map(item => <option key={item.id} value={item.id}>{item.label}</option>)}
    </GlassSelect>
    <GlassButton type="submit" variant="outline" aria-haspopup="dialog" pending={pending}
      isDisabled={Boolean(error) || buttonState === 'disabled'}>
      {pending ? <>准备预览<LoaderCircle size={16} data-eu-icon-state="pending" aria-hidden="true" /></> : <>预览封面<Maximize2 size={16} data-eu-icon-action="expand" aria-hidden="true" /></>}
    </GlassButton>
  </form>
}
`,p,`glass`);function b({open:e,onOpenChange:t,sheet:r,title:i,children:a}){return(0,_.jsx)(n,{open:e,onOpenChange:t,title:i,variant:r?`sheet`:`dialog`,className:r?`eu-proof-drawer`:`eu-proof-modal`,hideFooter:!0,closeButtonLabel:`关闭`+i,children:a})}function x(e){let{resolvedMode:n,reducedMotion:r}=c();return(0,_.jsx)(t,{mode:n,motion:r?`reduced`:`system`,className:`eu-proof-glass`,children:(0,_.jsx)(l.Provider,{value:u,children:(0,_.jsx)(f,{...e,Form:v,Overlay:b,code:y})})})}export{x as default};