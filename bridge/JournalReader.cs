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
        protected override void OnStateChange()
        {
            if (State == State.SetDefaults) Name = "IFVG Journal Reader";
            if (State == State.Active)
            {
                var names = (Environment.GetEnvironmentVariable("IFVG_ACCOUNTS") ?? "").Split(';');
                lock (Account.All)
                foreach (var a in Account.All)
                {
                    if (String.IsNullOrEmpty(a.Name) || Array.IndexOf(names,a.Name)<0) continue;
                    accounts.Add(a);
                    a.ExecutionUpdate += Receive;
                    lock (a.Executions) foreach (var x in a.Executions) Record(x);
                }
            }
            if (State == State.Terminated)
            {
                foreach (var a in accounts) a.ExecutionUpdate -= Receive;
                accounts.Clear();
            }
        }
        void Receive(object sender, ExecutionEventArgs e) { Record(e.Execution); }
        void Record(Execution x)
        {
            try
            {
                if (x == null || x.Order == null || String.IsNullOrEmpty(x.ExecutionId)) return;
                var side = x.Order.OrderAction;
                int sign = (side == OrderAction.Buy || side == OrderAction.BuyToCover) ? 1 : -1;
                object[] values = { x.Account.Name, x.Instrument.FullName, x.ExecutionId,
                    x.Time.ToString("yyyy-MM-dd HH:mm:ss.fffffff",CultureInfo.InvariantCulture),
                    sign*x.Quantity, x.Price, x.Instrument.MasterInstrument.PointValue, x.Commission };
                string line = String.Join(",", Array.ConvertAll(values, v =>
                    "\"" + Convert.ToString(v,CultureInfo.InvariantCulture).Replace("\"","\"\"") + "\""));
                lock (gate)
                {
                    Directory.CreateDirectory(folder);
                    File.AppendAllText(Path.Combine(folder,"fills.csv"),line+Environment.NewLine);
                }
            }
            catch(Exception e) { Print("IFVG export: "+e.Message); }
        }
    }
}
