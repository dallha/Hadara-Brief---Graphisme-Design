import React, { useState, useEffect } from 'react';
import { useTranslation } from 'react-i18next';
import { Search, Plus, Check } from 'lucide-react';

interface Client {
  id: string;
  name: string;
  organization?: string;
  whatsapp?: string;
  email?: string;
  address?: string;
}

interface Props {
  value?: string; // Client ID
  onChange: (clientId: string) => void;
  onClientData?: (client: Client) => void;
}

export const HadaraClientCombobox: React.FC<Props> = ({ value, onChange, onClientData }) => {
  const { t } = useTranslation('billing');
  const [clients, setClients] = useState<Client[]>([]);
  const [search, setSearch] = useState('');
  const [isOpen, setIsOpen] = useState(false);
  const [isCreating, setIsCreating] = useState(false);
  const [newClient, setNewClient] = useState({ name: '', organization: '', whatsapp: '', email: '', address: '' });
  
  useEffect(() => {
    fetch('/api/billing/clients/')
      .then(r => r.json())
      .then(data => {
        if (Array.isArray(data)) {
          setClients(data);
        } else if (data.results && Array.isArray(data.results)) {
          setClients(data.results);
        }
      })
      .catch(err => console.error("Erreur chargement clients", err));
  }, []);

  const filteredClients = clients.filter(c => 
    c.name.toLowerCase().includes(search.toLowerCase()) || 
    (c.organization && c.organization.toLowerCase().includes(search.toLowerCase())) ||
    (c.whatsapp && c.whatsapp.includes(search))
  );

  const selectedClient = clients.find(c => c.id === value);

  const handleCreate = async () => {
    if (!newClient.name || !newClient.whatsapp) return;
    
    try {
      const res = await fetch('/api/billing/clients/', { 
        method: 'POST', 
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(newClient) 
      });
      const created = await res.json();
      
      setClients(prev => [created, ...prev]);
      onChange(created.id);
      onClientData?.(created);
      setIsCreating(false);
      setIsOpen(false);
      setNewClient({ name: '', organization: '', whatsapp: '', email: '', address: '' });
    } catch (err) {
      console.error("Erreur création client", err);
    }
  };

  return (
    <div className="relative">
      <div 
        className="w-full bg-[#111827] border border-[#335A79] rounded-xl p-3 text-white flex items-center justify-between cursor-pointer"
        onClick={() => setIsOpen(!isOpen)}
      >
        <div className="flex flex-col">
          <span className="text-sm text-gray-400">{t('clientCombobox.label')}</span>
          <span className="font-medium">{selectedClient ? selectedClient.name : t('clientCombobox.placeholder')}</span>
        </div>
      </div>

      {isOpen && (
        <div className="absolute top-full left-0 right-0 mt-2 bg-[#111827] border border-[#335A79] rounded-xl shadow-xl z-50 overflow-hidden">
          {!isCreating ? (
            <>
              <div className="p-3 border-b border-[#1f2937] flex items-center">
                <Search size={16} className="text-gray-400 mr-2" />
                <input 
                  type="text" 
                  className="bg-transparent text-white outline-none w-full"
                  placeholder={t('clientCombobox.searchPlaceholder')}
                  value={search}
                  onChange={e => setSearch(e.target.value)}
                  autoFocus
                />
              </div>
              <div className="max-h-60 overflow-y-auto">
                {filteredClients.map(c => (
                  <div 
                    key={c.id} 
                    className="p-3 hover:bg-[#1f2937] cursor-pointer flex justify-between items-center"
                    onClick={() => { onChange(c.id); onClientData?.(c); setIsOpen(false); }}
                  >
                    <div>
                      <div className="font-medium text-white">{c.name}</div>
                      <div className="text-sm text-gray-400">{c.whatsapp} • {c.organization}</div>
                    </div>
                    {value === c.id && <Check size={16} className="text-[#00C9A7]" />}
                  </div>
                ))}
                {filteredClients.length === 0 && (
                  <div className="p-3 text-gray-400 text-center">{t('clientCombobox.noClients')}</div>
                )}
              </div>
              <div 
                className="p-3 border-t border-[#1f2937] text-[#00C9A7] font-medium cursor-pointer hover:bg-[#1f2937] flex items-center justify-center"
                onClick={() => setIsCreating(true)}
              >
                <Plus size={16} className="mr-2" /> {t('clientCombobox.createNew')}
              </div>
            </>
          ) : (
            <div className="p-4 space-y-3">
              <h3 className="text-white font-medium mb-2">{t('clientCombobox.newClientTitle')}</h3>
              <input type="text" placeholder={t('clientCombobox.namePlaceholder')} className="w-full bg-[#070B18] border border-[#335A79] rounded p-2 text-white" value={newClient.name} onChange={e => setNewClient({...newClient, name: e.target.value})} />
              <input type="text" placeholder={t('clientCombobox.orgPlaceholder')} className="w-full bg-[#070B18] border border-[#335A79] rounded p-2 text-white" value={newClient.organization} onChange={e => setNewClient({...newClient, organization: e.target.value})} />
              <input type="text" placeholder={t('clientCombobox.whatsappPlaceholder')} className="w-full bg-[#070B18] border border-[#335A79] rounded p-2 text-white" value={newClient.whatsapp} onChange={e => setNewClient({...newClient, whatsapp: e.target.value})} />
              <input type="email" placeholder={t('clientCombobox.emailPlaceholder')} className="w-full bg-[#070B18] border border-[#335A79] rounded p-2 text-white" value={newClient.email} onChange={e => setNewClient({...newClient, email: e.target.value})} />
              <input type="text" placeholder={t('clientCombobox.addressPlaceholder')} className="w-full bg-[#070B18] border border-[#335A79] rounded p-2 text-white" value={newClient.address} onChange={e => setNewClient({...newClient, address: e.target.value})} />
              <div className="flex space-x-2 pt-2">
                <button className="flex-1 p-2 bg-gray-700 text-white rounded" onClick={() => setIsCreating(false)}>{t('common:actions.cancel')}</button>
                <button className="flex-1 p-2 bg-[#00C9A7] text-[#070B18] font-medium rounded" onClick={handleCreate} disabled={!newClient.name || !newClient.whatsapp}>{t('clientCombobox.createBtn')}</button>
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  );
};
