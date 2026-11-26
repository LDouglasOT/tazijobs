import { api } from '../api'
import { PageHead, useLoad } from '../components/ui'
import { useState } from 'react'
import { Plus, Edit2, Trash2, ChevronUp, ChevronDown, Smartphone, Link2, FileText, ClipboardList, CreditCard, MessageSquare, LifeBuoy, MoreHorizontal, ChevronRight } from 'lucide-react'

const actionTypes = [
  { value: 'flow', label: 'Flow', icon: Smartphone },
  { value: 'link', label: 'Link', icon: Link2 },
  { value: 'form', label: 'Form', icon: FileText },
  { value: 'status', label: 'Status', icon: ClipboardList },
  { value: 'documents', label: 'Documents', icon: FileText },
  { value: 'payments', label: 'Payments', icon: CreditCard },
  { value: 'support', label: 'Support', icon: LifeBuoy },
] as const

const regions = ['gulf', 'western', 'both'] as const
const categories = ['skilled', 'general'] as const

interface MenuItem {
  id: string
  parent_id: string | null
  title: string
  description: string | null
  action_type: string
  action_value: string | null
  icon: string | null
  display_order: number
  visible_regions: string[]
  visible_categories: string[]
  children?: MenuItem[]
}

interface MenuItemProps {
  item: MenuItem
  level: number
  onEdit: (item: MenuItem) => void
  onDelete: (item: MenuItem) => void
  onMoveUp: (item: MenuItem) => void
  onMoveDown: (item: MenuItem) => void
  onAddChild: (parentId: string) => void
}

const MenuItemComponent = ({ item, level, onEdit, onDelete, onMoveUp, onMoveDown, onAddChild }: MenuItemProps) => (
  <div className="panel p-4" style={{ marginLeft: `${level * 24}px`, borderLeft: level > 0 ? '3px solid var(--brand)' : 'none' }}>
    <div className="flex items-start gap-3">
      {level > 0 && <ChevronRight className="text-muted mt-1" />}
      <div className="flex-1 min-w-0">
        <div className="flex items-center gap-2 flex-wrap">
          <span className="font-medium truncate">{item.title}</span>
          <span className="px-2 py-0.5 text-xs rounded bg-brand/10 text-brand">{item.action_type}</span>
        </div>
        <div className="text-xs text-muted flex flex-wrap gap-2 mt-1">
          {item.description && <span>{item.description}</span>}
          {item.visible_regions.length > 0 && <span>Regions: {item.visible_regions.join(', ')}</span>}
          {item.visible_categories.length > 0 && <span>Categories: {item.visible_categories.join(', ')}</span>}
          {item.action_value && <span className="font-mono text-xs truncate max-w-[200px]">{item.action_value}</span>}
        </div>
        {item.children && item.children.length > 0 && (
          <div className="mt-3 space-y-2">
            {item.children.map((child, index) => (
              <MenuItemComponent
                key={child.id}
                item={child}
                level={level + 1}
                onEdit={onEdit}
                onDelete={onDelete}
                onMoveUp={onMoveUp}
                onMoveDown={onMoveDown}
                onAddChild={onAddChild}
              />
            ))}
          </div>
        )}
      </div>
      <div className="flex items-center gap-1 flex-wrap">
        <button onClick={() => onAddChild(item.id)} className="btn-secondary btn-sm" title="Add child">
          <Plus className="w-4 h-4" />
        </button>
        <button onClick={() => onMoveUp(item)} className="btn-secondary btn-sm" title="Move up" disabled={!canMoveUp(item)}>
          <ChevronUp className="w-4 h-4" />
        </button>
        <button onClick={() => onMoveDown(item)} className="btn-secondary btn-sm" title="Move down" disabled={!canMoveDown(item)}>
          <ChevronDown className="w-4 h-4" />
        </button>
        <button onClick={() => onEdit(item)} className="btn-secondary btn-sm">Edit</button>
        <button onClick={() => onDelete(item)} className="btn-secondary btn-sm text-danger hover:bg-red-50">Delete</button>
      </div>
    </div>
  </div>
)

function canMoveUp(item: MenuItem): boolean {
  return item.display_order > 0
}

function canMoveDown(item: MenuItem): boolean {
  return true // We'll check on backend
}

export default function CompanyMenu() {
  const [items, setItems] = useState<MenuItem[]>([])
  const [loading, setLoading] = useState(true)
  const [editingItem, setEditingItem] = useState<MenuItem | null>(null)
  const [showForm, setShowForm] = useState(false)
  const [formData, setFormData] = useState({
    parentId: '',
    title: '',
    description: '',
    actionType: 'flow' as typeof actionTypes[0]['value'],
    actionValue: '',
    icon: '',
    displayOrder: 0,
    visibleRegions: ['both'] as string[],
    visibleCategories: ['skilled', 'general'] as string[],
  })
  
  const { data, error, reload } = useLoad(
    async () => {
      const res = await api('/overseas/company/menu')
      // Build tree structure
      const itemMap = new Map<string, MenuItem>()
      const roots: MenuItem[] = []
      
      res.forEach((item: any) => {
        const menuItem: MenuItem = {
          id: item.id,
          parent_id: item.parent_id,
          title: item.title,
          description: item.description,
          action_type: item.action_type,
          action_value: item.action_value,
          icon: item.icon,
          display_order: item.display_order,
          visible_regions: item.visible_regions || ['both'],
          visible_categories: item.visible_categories || ['skilled', 'general'],
          children: [],
        }
        itemMap.set(item.id, menuItem)
      })
      
      itemMap.forEach(item => {
        if (item.parent_id && itemMap.has(item.parent_id)) {
          const parent = itemMap.get(item.parent_id)!
          if (!parent.children) parent.children = []
          parent.children.push(item)
        } else {
          roots.push(item)
        }
      })
      
      // Sort by display_order
      const sortItems = (arr: MenuItem[]) => {
        arr.sort((a, b) => a.display_order - b.display_order)
        arr.forEach(item => {
          if (item.children && item.children.length > 0) {
            sortItems(item.children)
          }
        })
      }
      sortItems(roots)
      
      setItems(roots)
      setLoading(false)
    },
    []
  )
  
  if (error) return <p className="text-danger">{error}</p>
  if (loading) return <p className="text-muted">Loading…</p>
  
  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    try {
      if (editingItem) {
        await api(`/overseas/company/menu/${editingItem.id}`, {
          method: 'PATCH',
          body: formData,
        })
      } else {
        await api('/overseas/company/menu', {
          method: 'POST',
          body: formData,
        })
      }
      setShowForm(false)
      setEditingItem(null)
      resetForm()
      reload()
    } catch (e) {
      console.error('Failed to save menu item', e)
      alert('Failed to save menu item')
    }
  }
  
  const handleDelete = async (item: MenuItem) => {
    if (!confirm(`Delete "${item.title}"? This will also delete any child items.`)) return
    try {
      await api(`/overseas/company/menu/${item.id}`, { method: 'DELETE' })
      reload()
    } catch (e) {
      console.error('Failed to delete menu item', e)
      alert('Failed to delete menu item')
    }
  }
  
  const resetForm = () => {
    setFormData({
      parentId: '',
      title: '',
      description: '',
      actionType: 'flow',
      actionValue: '',
      icon: '',
      displayOrder: 0,
      visibleRegions: ['both'],
      visibleCategories: ['skilled', 'general'],
    })
  }
  
  const handleEdit = (item: MenuItem) => {
    setEditingItem(item)
    setFormData({
      parentId: item.parent_id || '',
      title: item.title,
      description: item.description || '',
      actionType: item.action_type as typeof actionTypes[0]['value'],
      actionValue: item.action_value || '',
      icon: item.icon || '',
      displayOrder: item.display_order,
      visibleRegions: item.visible_regions,
      visibleCategories: item.visible_categories,
    })
    setShowForm(true)
  }
  
  const handleAddRoot = () => {
    setEditingItem(null)
    resetForm()
    setShowForm(true)
  }
  
  const handleAddChild = (parentId: string) => {
    setEditingItem(null)
    resetForm()
    setFormData({ ...formData, parentId })
    setShowForm(true)
  }
  
  const handleMoveUp = async (item: MenuItem) => {
    if (item.display_order === 0) return
    try {
      await api(`/overseas/company/menu/${item.id}`, {
        method: 'PATCH',
        body: { displayOrder: item.display_order - 1 },
      })
      reload()
    } catch (e) {
      console.error('Failed to move item up', e)
    }
  }
  
  const handleMoveDown = async (item: MenuItem) => {
    try {
      await api(`/overseas/company/menu/${item.id}`, {
        method: 'PATCH',
        body: { displayOrder: item.display_order + 1 },
      })
      reload()
    } catch (e) {
      console.error('Failed to move item down', e)
    }
  }
  
  const getAllItems = (arr: MenuItem[]): MenuItem[] => {
    let result: MenuItem[] = []
    arr.forEach(item => {
      result.push(item)
      if (item.children && item.children.length > 0) {
        result = result.concat(getAllItems(item.children))
      }
    })
    return result
  }
  
  const allItems = getAllItems(items)
  
  return (
    <>
      <PageHead title="Menu Builder" hint="Build your agency's WhatsApp menu. Use up/down arrows to reorder." />
      
      <div className="panel mb-6 p-4 flex flex-wrap gap-4">
        <button className="btn-primary" onClick={handleAddRoot}>
          <Plus className="w-4 h-4 mr-2" /> Add Root Item
        </button>
        <div className="text-sm text-muted self-center">
          Max 3 reply buttons per level, 10 list rows. "Done" auto-added at top.
        </div>
      </div>
      
      {showForm && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/50">
          <div className="panel w-full max-w-2xl max-h-[90vh] overflow-y-auto">
            <form onSubmit={handleSubmit} className="p-6 space-y-4">
              <div className="flex items-center justify-between mb-4">
                <h3 className="text-lg font-bold">{editingItem ? 'Edit Menu Item' : 'Add Menu Item'}</h3>
                <button type="button" onClick={() => { setShowForm(false); setEditingItem(null); resetForm() }} className="text-muted hover:text-foreground">
                  <MoreHorizontal className="w-5 h-5" />
                </button>
              </div>
              
              <div>
                <label className="label">Parent Item</label>
                <select value={formData.parentId} onChange={e => setFormData({ ...formData, parentId: e.target.value })} className="input">
                  <option value="">Root level (no parent)</option>
                  {allItems.map(item => (
                    <option key={item.id} value={item.id}>{'  '.repeat(0)} {item.title}</option>
                  ))}
                </select>
              </div>
              
              <div>
                <label className="label" htmlFor="title">Title *</label>
                <input id="title" className="input" maxLength={24} value={formData.title} onChange={e => setFormData({ ...formData, title: e.target.value })} required />
                <p className="text-xs text-muted">Max 24 characters</p>
              </div>
              
              <div>
                <label className="label" htmlFor="description">Description</label>
                <input id="description" className="input" maxLength={72} value={formData.description} onChange={e => setFormData({ ...formData, description: e.target.value })} />
                <p className="text-xs text-muted">Max 72 characters</p>
              </div>
              
              <div>
                <label className="label" htmlFor="actionType">Action Type *</label>
                <select id="actionType" value={formData.actionType} onChange={e => setFormData({ ...formData, actionType: e.target.value as typeof actionTypes[0]['value'] })} className="input" required>
                  {actionTypes.map(a => <option key={a.value} value={a.value}>{a.label}</option>)}
                </select>
              </div>
              
              <div>
                <label className="label" htmlFor="actionValue">Action Value</label>
                <input id="actionValue" className="input" value={formData.actionValue} onChange={e => setFormData({ ...formData, actionValue: e.target.value })} placeholder="Flow ID, URL, form key, etc." />
                <p className="text-xs text-muted">Depends on action type (flow ID, URL, form key, status key, etc.)</p>
              </div>
              
              <div>
                <label className="label" htmlFor="icon">Icon (emoji)</label>
                <input id="icon" className="input" maxLength={10} value={formData.icon} onChange={e => setFormData({ ...formData, icon: e.target.value })} placeholder="📋" />
              </div>
              
              <div>
                <label className="label" htmlFor="displayOrder">Display Order</label>
                <input id="displayOrder" type="number" className="input" value={formData.displayOrder} onChange={e => setFormData({ ...formData, displayOrder: Number(e.target.value) })} min={0} />
              </div>
              
              <div>
                <label className="label">Visible Regions</label>
                <div className="flex gap-4">
                  {regions.map(r => (
                    <label key={r} className="flex items-center gap-2">
                      <input type="checkbox" checked={formData.visibleRegions.includes(r)} onChange={e => setFormData({ ...formData, visibleRegions: e.target.checked ? [...formData.visibleRegions, r] : formData.visibleRegions.filter(x => x !== r) })} />
                      <span className="capitalize">{r}</span>
                    </label>
                  ))}
                </div>
              </div>
              
              <div>
                <label className="label">Visible Categories</label>
                <div className="flex gap-4">
                  {categories.map(c => (
                    <label key={c} className="flex items-center gap-2">
                      <input type="checkbox" checked={formData.visibleCategories.includes(c)} onChange={e => setFormData({ ...formData, visibleCategories: e.target.checked ? [...formData.visibleCategories, c] : formData.visibleCategories.filter(x => x !== c) })} />
                      <span className="capitalize">{c}</span>
                    </label>
                  ))}
                </div>
              </div>
              
              <div className="flex gap-3 justify-end pt-4 border-t border-line">
                <button type="button" onClick={() => { setShowForm(false); setEditingItem(null); resetForm() }} className="btn-secondary">Cancel</button>
                <button type="submit" className="btn-primary">{editingItem ? 'Update' : 'Create'}</button>
              </div>
            </form>
          </div>
        </div>
      )}
      
      <div className="space-y-4">
        {items.length === 0 ? (
          <div className="panel p-12 text-center">
            <Smartphone className="w-16 h-16 mx-auto text-muted mb-4" />
            <h3 className="text-lg font-medium mb-2">No menu items yet</h3>
            <p className="text-muted mb-6">Create your first menu item to start building your WhatsApp menu.</p>
            <button className="btn-primary" onClick={handleAddRoot}>
              <Plus className="w-4 h-4 mr-2" /> Add Root Item
            </button>
          </div>
        ) : (
          items.map(item => (
            <MenuItemComponent
              key={item.id}
              item={item}
              level={0}
              onEdit={handleEdit}
              onDelete={handleDelete}
              onMoveUp={handleMoveUp}
              onMoveDown={handleMoveDown}
              onAddChild={handleAddChild}
            />
          ))
        )}
      </div>
    </>
  )
}