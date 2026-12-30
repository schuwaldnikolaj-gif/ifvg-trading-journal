using System;
using System.IO;
using System.Globalization;
using System.Collections.Generic;
using NinjaTrader.Cbi;
using NinjaTrader.NinjaScript;

namespace NinjaTrader.NinjaScript.AddOns
{
    public class JournalReader : AddOnBase
    {
        readonly List<Account> accounts = new List<Account>();
        readonly object gate = new object();
        readonly string folder = Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.LocalApplicationData), "IFVG");
        readonly HashSet<string> written = new HashSet<string>();
        readonly object scanGate = new object();
        System.Threading.Timer timer;
        volatile bool running;

        protected override void OnStateChange()
        {
            if (State == State.SetDefaults) Name = "IFVG Journal Reader";
            if (State == State.Active)
            {
                running = true;
                timer = new System.Threading.Timer(Scan, null, 0, 30000);
            }
            if (State == State.Terminated)
            {
                running = false;
                if (timer != null) timer.Dispose();
                lock (scanGate)
                {
                    foreach (var a in accounts) a.ExecutionUpdate -= Receive;
                    accounts.Clear();
                }
            }
        }

        // Reconcile connections and replay the execution history currently held by NT.
        void Scan(object state)
        {
            if (!System.Threading.Monitor.TryEnter(scanGate)) return;
            try
            {
                if (!running) return;
                var configured = Environment.GetEnvironmentVariable("IFVG_ACCOUNTS") ?? "";
                var names = new HashSet<string>(configured.Split(';'));
                var selected = new List<Account>();
                lock (Account.All)
                foreach (var a in Account.All)
                {
                    if (String.IsNullOrEmpty(a.Name) || a.Connection == null ||
                        a.Connection.Status != ConnectionStatus.Connected) continue;
                    if (configured.Length == 0 ? a.Name.StartsWith("FNFT",StringComparison.OrdinalIgnoreCase)
                                               : names.Contains(a.Name)) selected.Add(a);
                }
                if (configured.Length == 0 && selected.Count != 2) selected.Clear();
                foreach (var a in accounts.ToArray())
                    if (!selected.Contains(a)) { a.ExecutionUpdate -= Receive; accounts.Remove(a); }
                foreach (var a in selected)
                {
                    if (!accounts.Contains(a)) { accounts.Add(a); a.ExecutionUpdate += Receive; }
                    List<Execution> snapshot;
                    lock (a.Executions) snapshot = new List<Execution>(a.Executions);
                    foreach (var x in snapshot) Record(x);
                }
                Directory.CreateDirectory(folder);
                File.WriteAllLines(Path.Combine(folder,"connected.txt"),selected.ConvertAll(a=>a.Name));
            }
            catch(Exception e) { Print("IFVG scan: "+e.Message); }
            finally { System.Threading.Monitor.Exit(scanGate); }
        }
        void Receive(object sender, ExecutionEventArgs e) { Record(e.Execution); }
        void Record(Execution x)
        {
            try
            {
                if (!running || x == null || x.Order == null || String.IsNullOrEmpty(x.ExecutionId)) return;
                var side = x.Order.OrderAction;
                int sign = (side == OrderAction.Buy || side == OrderAction.BuyToCover) ? 1 : -1;
                object[] values = { x.Account.Name, x.Instrument.FullName, x.ExecutionId,
                    x.Time.ToString("yyyy-MM-dd HH:mm:ss.fffffff",CultureInfo.InvariantCulture),
                    sign*x.Quantity, x.Price, x.Instrument.MasterInstrument.PointValue, x.Commission };
                string line = String.Join(",", Array.ConvertAll(values, v =>
                    "\"" + Convert.ToString(v,CultureInfo.InvariantCulture).Replace("\"","\"\"") + "\""));
                lock (gate)
                {
                    string key = x.Account.Name + "|" + x.Instrument.FullName + "|" + x.ExecutionId;
                    if (written.Contains(key)) return;
                    Directory.CreateDirectory(folder);
                    File.AppendAllText(Path.Combine(folder,"fills.csv"),line+Environment.NewLine);
                    written.Add(key);
                }
            }
            catch(Exception e) { Print("IFVG export: "+e.Message); }
        }
    }
}
